"""Development-only catalog completion using local Argos/CTranslate2 models.

No network calls, credentials, game saves, or runtime dependency. Models must be
downloaded separately from the official Argos package index. Output is staged
unless --apply is explicitly supplied. Existing translations are never replaced.
"""
import argparse
import json
import re
import subprocess
import sys
import time
import zipfile
from pathlib import Path


PLACEHOLDER = re.compile(r"{{\s*[^{}]+\s*}}")
MODEL_CODES = {"pt-BR": "pt", "zh-Hans": "zh"}


def placeholders(value):
    return sorted(PLACEHOLDER.findall(value))


def valid(key, value):
    return isinstance(value, str) and bool(value.strip()) and placeholders(key) == placeholders(value)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--models", type=Path, required=True)
    parser.add_argument("--python-modules", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--languages", nargs="+", default=["es", "fr", "zh-Hans", "tr", "ar", "hi", "ur", "it", "pt-BR"])
    parser.add_argument("--limit", type=int)
    parser.add_argument("--apply", action="store_true")
    parser.add_argument("--retry-unchanged", action="store_true")
    args = parser.parse_args()
    sys.path.insert(0, str(args.python_modules.resolve()))
    import ctranslate2
    import sentencepiece
    import pysbd
    segmenter = pysbd.Segmenter(language="en", clean=False)

    root = Path(__file__).resolve().parent.parent
    common = json.loads(subprocess.check_output([
        "node", "-e", "console.log(JSON.stringify(require('./scripts/localization-catalogs.cjs').readCommonCatalogs(process.cwd())))",
    ], cwd=root, encoding="utf-8"))
    english = json.loads((root / "src/i18n/locales/en.json").read_text(encoding="utf-8"))
    args.output.mkdir(parents=True, exist_ok=True)
    for locale in args.languages:
        started = time.monotonic()
        code = MODEL_CODES.get(locale, locale)
        directory = args.models / code
        if not directory.exists():
            directory.mkdir()
            with zipfile.ZipFile(args.models / (code + ".zip")) as archive:
                # Extract model/tokenizer data only, never executable package files.
                for entry in archive.infolist():
                    destination = (directory / entry.filename).resolve()
                    if not destination.is_relative_to(directory.resolve()):
                        raise ValueError("Model archive contains an unsafe path")
                    if not entry.is_dir() and ("/model/" in entry.filename or entry.filename.endswith("sentencepiece.model")):
                        archive.extract(entry, directory)
        model_root = next(directory.rglob("sentencepiece.model")).parent
        tokenizer = sentencepiece.SentencePieceProcessor(model_file=str(model_root / "sentencepiece.model"))
        engine = ctranslate2.Translator(str(model_root / "model"), device="cpu", compute_type="int8", inter_threads=1, intra_threads=4)

        target_file = root / "src/i18n/locales" / (locale + ".json")
        current = json.loads(target_file.read_text(encoding="utf-8"))
        effective = {**current, **common[locale]}
        stage_file = args.output / (locale + ".json")
        staged = json.loads(stage_file.read_text(encoding="utf-8")) if stage_file.exists() else {}
        normalized = {re.sub(r"\s+", " ", k).strip().casefold(): v for k, v in effective.items()}
        missing = [key for key in english if not valid(key, effective.get(key)) and not valid(key, staged.get(key))]
        if args.retry_unchanged:
            missing += [key for key, value in staged.items() if key in english and not valid(key, effective.get(key)) and key.casefold() == value.casefold() and re.search(r'[A-Za-z]{3}', PLACEHOLDER.sub('', key))]
        if args.limit:
            missing = missing[:args.limit]

        def batch_translate(texts):
            segments, lengths, quotes = [], [], []
            for text in texts:
                quote = text[0] if len(text) > 1 and text[0] == text[-1] and text[0] in ['"', "'"] else ''
                content = text[1:-1] if quote else text
                parts = segmenter.segment(content) or [content]
                lengths.append(len(parts))
                quotes.append(quote)
                segments.extend(parts)
            tokens = [tokenizer.encode(text.strip(), out_type=str) for text in segments]
            results = engine.translate_batch(tokens, beam_size=4, replace_unknowns=True, length_penalty=0.2, max_batch_size=32, max_input_length=512, max_decoding_length=512)
            translated = iter(tokenizer.decode(result.hypotheses[0]).strip() for result in results)
            return [quote + ' '.join(next(translated) for _ in range(count)) + quote for count, quote in zip(lengths, quotes)]

        rejected = []
        for start in range(0, len(missing), 24):
            keys = missing[start:start + 24]
            prepared, protections = [], []
            for key in keys:
                slots = []
                def protect(match):
                    number = 123 + len(slots) * 17
                    while re.search(r'(?<!\d)' + str(number) + r'(?!\d)', key) or any(token == str(number) for token, _ in slots):
                        number += 1
                    token = str(number)
                    slots.append((token, match.group()))
                    return token
                protected = PLACEHOLDER.sub(protect, key)
                prepared.append(protected.lower() if args.retry_unchanged and key in staged else protected)
                protections.append(slots)
            results = batch_translate(prepared)
            for key, result, slots in zip(keys, results, protections):
                reused = normalized.get(re.sub(r"\s+", " ", key).strip().casefold())
                if valid(key, reused) and (not args.retry_unchanged or reused.casefold() != key.casefold()):
                    result = reused.upper() if key.isupper() else reused
                else:
                    # Some models localize decimal digits. Restore only our sentinels.
                    def latin_digits(match):
                        import unicodedata
                        return ''.join(str(unicodedata.digit(char)) for char in match.group())
                    result = re.sub(r"\d+", latin_digits, result)
                    for token, placeholder in slots:
                        result = re.sub(r'(?<!\d)' + token + r'(?!\d)', lambda _: placeholder, result)
                    if not valid(key, result):
                        # Never invent, duplicate, drop or append placeholders. If a
                        # model loses one, translate literal spans independently.
                        spans = PLACEHOLDER.split(key)
                        translated_spans = batch_translate([span for span in spans if re.search('[a-zA-Z]', span)])
                        iterator = iter(translated_spans)
                        values = [next(iterator) if re.search('[a-zA-Z]', span) else span for span in spans]
                        result = values[0]
                        for (_, placeholder), value in zip(slots, values[1:]):
                            result += placeholder + value
                if valid(key, result):
                    staged[key] = result
                else:
                    rejected.append(key)
            stage_file.write_text(json.dumps(staged, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
            print(f"{locale}: {min(start + 24, len(missing))}/{len(missing)} ({time.monotonic() - started:.0f}s)", flush=True)
        unchanged = [key for key, value in staged.items() if key.casefold() == value.casefold() and re.search(r'[A-Za-z]{3}', PLACEHOLDER.sub('', key))]
        report = {"locale": locale, "engine": "Argos / CTranslate2 offline", "machineTranslated": len(staged), "requiresLinguisticReview": True, "unchangedForReview": unchanged, "rejected": rejected}
        (args.output / (locale + ".report.json")).write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        if args.apply:
            # Re-read before merging: never overwrite edits made while inference ran.
            latest = json.loads(target_file.read_text(encoding="utf-8"))
            for key, value in staged.items():
                if not valid(key, latest.get(key)) and valid(key, value):
                    if key.casefold() == value.casefold():
                        value = key
                    common_key = next((candidate for candidate in common[locale] if candidate.casefold() == key.casefold()), None)
                    if common_key:
                        value = common[locale][common_key]
                    latest[key] = value
            temporary = target_file.with_suffix('.translation.tmp')
            temporary.write_text(json.dumps(latest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
            temporary.replace(target_file)
        del engine


if __name__ == "__main__":
    main()
