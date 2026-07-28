import re
import sys

def process_file(filepath):
    with open(filepath, 'r', encoding='utf-8') as f:
        content = f.read()

    # Find <GameButton ... /> tags and replace them.
    # Since they can be multiline, we'll use a regex to find them, then parse/replace.
    def replacer(match):
        tag = match.group(0)
        
        # Extract disabled prop
        disabled_match = re.search(r'disabled=\{([^}]+)\}', tag)
        disabled_expr = disabled_match.group(1) if disabled_match else None
        
        # Remove cost, variant, icon props
        tag = re.sub(r'\bcost=\{[^}]+\}\s*', '', tag)
        tag = re.sub(r'\bvariant="[^"]+"\s*', '', tag)
        tag = re.sub(r'\bicon=\{[^}]+\}\s*', '', tag)
        tag = re.sub(r'\bdisabled=\{[^}]+\}\s*', '', tag)
        
        if disabled_expr:
            wrapper = f"<View style={{{{ opacity: {disabled_expr} ? 0.5 : 1, pointerEvents: {disabled_expr} ? 'none' : 'auto' as any }}}}>\n{tag}\n</View>"
            return wrapper
        return tag

    # Regex to find <GameButton ... /> ignoring inner child GameButtons? There are no children for GameButton.
    content = re.sub(r'<GameButton[^>]*?/>', replacer, content)

    with open(filepath, 'w', encoding='utf-8') as f:
        f.write(content)

process_file(r'f:\Projects\BusinessEmpire\src\screens\CrimeScreen.tsx')
print("Done CrimeScreen")
