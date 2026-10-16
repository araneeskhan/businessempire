// Dry run by default. Only --write changes UI callsites; never changes source data.
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const { readCommonCatalogs } = require('./localization-catalogs.cjs');

const PRESETS = new Set(['T3D', 'Body', 'BodyBold', 'Caption', 'Label', 'Value', 'ValueSm', 'Title', 'Heading', 'Display', 'Hero', 'Money']);
const UI_FIELDS = new Set(['title', 'label', 'description', 'desc', 'detail', 'body', 'name', 'subtitle', 'flavor', 'flavour', 'situation', 'perkDescription', 'effectDescription', 'summary', 'hint', 'opening', 'familiar', 'codename']);
const USER_FIELDS = /^(name|displayName|playerName|companyName|username|email|id|text|message|content|chat)$/i;
// Authored definitions may pass through component props without retaining the
// literal array's symbol. Do not include profile, world-player or chat types.
const CATALOG_TYPES = new Set([
  'TroopClassDef', 'CrimeDef', 'HeroDef', 'ResearchDef', 'AchievementDef', 'PropertyDef',
  'CeoEventDef', 'FleetDef', 'CrewMemberDef', 'FinishedGoodDef', 'AvatarDef', 'RawMaterialDef',
  'EconomicPhaseDef', 'CandidateDef', 'LegislativeBillDef', 'CeoOutcome', 'CoinSink',
  'ContractTierDef', 'CorruptOfficialDef', 'RouteDef', 'TransportDriverDef', 'ProtestDef',
  'FacilityDef', 'CollectibleDef', 'GoalDef', 'MilitaryResearchDef', 'SpinRewardDef',
  'PowerCardDef', 'RivalDef', 'ExecutiveDef', 'GoalChapter', 'AdvisorDef', 'PrestigeUpgradeDef',
  'StockDef', 'FactionDef', 'TerritoryDef', 'OperationDef', 'SubBusinessDef', 'FleetSubUpgradeDef',
  'TransportUpgradeDef', 'TransportHubDef', 'MegaProjectDef', 'ProjectStageDef', 'SynergyDef',
  'PacWaiverDef', 'OffshoreHavenDef', 'MarketEventDef', 'ChapterDef', 'ChapterGate',
  'GlobalUpgradeDef', 'ClauseDef', 'VentureDef', 'DemandEventDef', 'CloutTierDef',
  'BarracksLevelDef', 'HospitalLevelDef',
  'BoardroomDef', 'ChallengeDef', 'ContrabandDef', 'CrimeItem', 'CraftedItem',
  'ConsumableDef', 'TrainingCourse', 'FrontBusiness', 'LoanTierDef', 'NemesisDef',
  'CityChapter', 'CityChoice', 'SupplyOffer', 'ContractTemplate', 'ContractOffer',
  'ActiveContract', 'BlackMarketDeal', 'ActiveAuction', 'Play', 'Move', 'Candidate',
  'OperationsReport', 'ControlReport', 'DistrictReport', 'RiskReport', 'LegalCase',
  'PropertySpecialization', 'NemesisMessage', 'NotifDef', 'SeasonHistoryEntry',
  'CityHeadline', 'CityLegacy', 'RiskLine', 'BurnLine', 'AssetLine', 'LiabilityLine',
]);
const slash = value => value.replace(/\\/g, '/');
const normalize = value => value.replace(/\s+/g, ' ').trim();
// Reviewed presentation-only bindings. Keep this scoped by file: a variable
// called `title` or `label` elsewhere is not evidence that it is game copy.
const REVIEWED_UI = {
  'src/components/ActionCue.tsx': ['eyebrow', 'title', 'detail'],
  'src/components/ui/EmptyState.tsx': ['title', 'caption'],
  'src/components/ui/ScreenHeader.tsx': ['title', 'subtitle'],
  'src/components/ui/ReportModal.tsx': ['item.label', 'item.suffix'],
  'src/components/ui/GameTabBar.tsx': ['tab.label'],
  'src/components/army/ArmySectionCard.tsx': ['title', 'tag', 'description', 'stat.lbl', 'stat.val'],
  'src/components/world/MapControls.tsx': ['label'],
  'src/components/world/WorldMilitaryBrief.tsx': ['label'],
  'src/components/world/WorldMap.tsx': ['label'],
  'src/components/RivalStrategyDesk.tsx': ['quote.outcome.label', 'reason', 'report.title', 'report.detail'],
  'src/components/world/VenuePanel.tsx': ['report.title', 'report.detail', 'rule.project'],
  'src/components/world/WorldOperations.tsx': ['o.title', 'objectiveFormationIssue(o.kind, army)', 'reserveIssue(account, army)'],
  'src/components/world/WorldModal.tsx': ['confirmation.title', 'confirmation.detail', 'reserveIssue(account, army)'],
  'src/components/executives/ExecutiveBoardCard.tsx': ['diag.desc'],
  'src/components/SeasonCard.tsx': ['entry.title'],
  'src/components/city/EmpireCity.tsx': ['pop.label'],
  'src/components/DailySpinModal.tsx': ['describeReward(result)', 'describeReward(scaledSpinReward(reward, streak))', "spinning ? 'Good luck!' : ready ? 'Cash, XP, income surges and prestige tokens' : rewardCountdown(lastSpin + DAILY_COOLDOWN_MS - now)"],
  'src/components/PowerCardModal.tsx': ['effectDescription(card)', "isReady ? 'Tap to draw — could be legendary!' : countdownStr"],
  'src/components/MarketEventBanner.tsx': ['TIER_LABEL[def.targetTier]', 'effectLabel(def.multiplier)'],
  'src/components/world/BattleDebrief.tsx': ['label', 'data.summary', 'data.advice', "['Formation', 'Engagement', 'Recovery'][step]", 'line'],
  'src/components/army/ArmyCommandDesk.tsx': ['label'],
  'src/components/CheckEmailModal.tsx': ['c.heading', 'c.body', 'c.note'],
  'src/components/LevelUpModal.tsx': ['p.label', 'p.where'],
  'src/components/EngagementPanels.tsx': ['label', 'reason', 'renewalReason', 'fitoutReason', 'contact.memory[0]'],
  'src/components/EmpireOperations.tsx': ['blocked', 'chapter.text', 'contact.memory[0]'],
  'src/components/ProfilePanels.tsx': ['label', 'meta.badge'],
  'src/components/ProfileModal.tsx': ['label', 'title', 'description', 'currentTitle.title'],
  'src/components/CommsModal.tsx': ['title', 'detail'],
  'src/components/dashboard/DashboardActivity.tsx': ['category', 'title', 'detail'],
  'src/components/ControlNetwork.tsx': ['label', 'rule.benefit', 'rule.specialty', 'rule.agenda', 'm'],
  'src/components/LivingDistrictsPanel.tsx': ['METRIC_LABEL[metric]'],
  'src/components/RiskDesk.tsx': ['item.label', 'def.target', 'stage'],
  'src/components/IncomeDrivers.tsx': ['label'],
  'src/components/GoldCoinsModal.tsx': ['sink.pitch'],
  'src/components/LedgerTab.tsx': ['title', 'detail', 'action'],
  'src/components/StrategyPlanner.tsx': ['selected.where', 'candidate.where', 'duration(forecast.waitSeconds)', 'duration(forecast.paybackSeconds)'],
  'src/components/CrimeResultModal.tsx': ['label', 'title', 'sub', "crime?.name ?? 'Unknown Job'", "result.outcome === 'success' && result.witnessed ? 'Job completed. Witnesses saw you.' : cfg.sub"],
  'src/components/TaxOffice.tsx': ['label', 'reviewStage'],
  'src/components/PoliticsTab.tsx': ['label', 'candidate.party', 'candidate.platform'],
  'src/components/OffshoreTab.tsx': ['label', 'def.perkTitle', 'def.perkDesc'],
  'src/components/FleetWorkProgress.tsx': ['fleetUpgradeLabel(job)', "remaining > 0 ? fleetUpgradeStage(fleet.category, progress) : 'Finalising refit...'"],
  'src/components/city/CommerceDesk.tsx': ['title', 'goodLabels[id]', 'reason', 'batchReason', 'quote.reason', 'venture.background'],
  'src/screens/FinanceScreen.tsx': ['label', 'value', 'def.description', 'tx.label', 'r.title', 'deal.description', 'auction.description'],
  'src/screens/TransportationScreen.tsx': ['label', 'value', 'driver.role', 'driver.specialty', 'EFFECT_LABEL[upg.effect]', 'region.description', 'region.perks', 'op.description'],
  'src/screens/CollectiblesScreen.tsx': ['label', 'title', 'sub', 'def.categoryLabel', 'def.provenance'],
  'src/screens/PortfolioScreen.tsx': ['label', 'value', 'def.title', 'def.description'],
  'src/screens/CrimeScreen.tsx': ['label', 'theme.title', 'm.label', 'm.desc', 'gear.desc', 'item.description', 'def.description', 'SEVERITY_LABEL[tier]', 'TIER_INTERVAL_LABEL[tier]', 'emptyTitle', 'off.benefit', 'plan.blockedReason', 'def?.name ?? entry.crimeId'],
  'src/screens/ArmyScreen.tsx': ['label', 'title', 'action', 'empty', 'blurb', 'blocker', 'treatAllBlocker', 'r.label', 'r.sub', 'def.title', 'def.desc', 'insight.title', 'r.summary', 'report.summary', 'THREAT_BLURB[threat]', 'wDef.campaign.objective', 'SPY_VERDICT_LABEL[forecast.verdict]', 'BRANCH_BLURB[branch]', "RESEARCH_EFFECT_BLURB[def.target] ?? 'Improves your army.'"],
  'src/screens/LegalScreen.tsx': ['label', 'o.label', 'row.label', 'row.trust', 'def.description', 'n.body'],
  'src/screens/LivingCityScreen.tsx': ['label', 'metric', 'choice.label', 'marker.title', 'report.title', 'report.detail', 'rule.tagline'],
  'src/screens/LegalDocumentScreen.tsx': ['p', 'b', 'section.heading'],
};

function unwrap(node) {
  while (node && (ts.isParenthesizedExpression(node) || ts.isAsExpression(node) || ts.isNonNullExpression(node) || ts.isSatisfiesExpression(node))) node = node.expression;
  return node;
}

// Match JSX's whitespace rules; do not silently join lines or discard inline spaces.
function jsxText(node) {
  return decodeEntities(node.text.split(/\r\n|\n|\r/).map((line, index, lines) => {
    let value = line.replace(/\t/g, ' ');
    if (index) value = value.replace(/^ +/, '');
    if (index < lines.length - 1) value = value.replace(/ +$/, '');
    return value ? value + (index < lines.length - 1 && lines.slice(index + 1).some(next => next.trim()) ? ' ' : '') : '';
  }).join(''));
}

function decodeEntities(value) {
  const named = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0' };
  return value.replace(/&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi, (all, key) => {
    if (key[0] !== '#') return named[key.toLowerCase()];
    const point = key[1].toLowerCase() === 'x' ? parseInt(key.slice(2), 16) : Number(key.slice(1));
    return point <= 0x10ffff ? String.fromCodePoint(point) : all;
  });
}

function transformSource(source, fileName, options = {}) {
  const tree = options.sourceFile ?? ts.createSourceFile(fileName, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const checker = options.checker;
  const keys = options.keys ?? new Set();
  const known = value => keys.has(normalize(value).toLowerCase());
  const reviewed = new Set(REVIEWED_UI[slash(path.relative(path.resolve(__dirname, '..'), fileName))] ?? []);
  const edits = [], unsupported = [], counts = { examinedRawText: 0, examinedPresets: 0, optedIn: 0, rawText: 0, templates: 0, numericFragments: 0, trustedFields: 0, alreadyOptedIn: 0, preservedUserData: 0 };
  const proposals = [];
  const tags = new Map(), importedSymbols = new Map(), messageTags = new Map();
  const identifiers = new Set(), localBindings = new Set();
  function inventory(node) {
    if (ts.isIdentifier(node)) identifiers.add(node.text);
    if ((ts.isVariableDeclaration(node) || ts.isParameter(node) || ts.isBindingElement(node) || ts.isFunctionDeclaration(node) || ts.isClassDeclaration(node)) && node.name && ts.isIdentifier(node.name)) localBindings.add(node.name.text);
    ts.forEachChild(node, inventory);
  }
  inventory(tree);
  const unique = base => { let name = base, index = 2; while (identifiers.has(name)) name = base + index++; identifiers.add(name); return name; };
  for (const statement of tree.statements) {
    if (!ts.isImportDeclaration(statement) || !ts.isStringLiteral(statement.moduleSpecifier) || statement.importClause?.isTypeOnly) continue;
    const module = statement.moduleSpecifier.text;
    const bindings = statement.importClause?.namedBindings;
    if (bindings && ts.isNamedImports(bindings)) for (const binding of bindings.elements) {
      if (binding.isTypeOnly) continue;
      const original = (binding.propertyName ?? binding.name).text;
      if (/\/i18n\/LocalizedText$/.test(module) && original === 'LocalizedMessage') {
        messageTags.set(binding.name.text, checker?.getSymbolAtLocation(binding.name));
      }
      if ((module === 'react-native' && original === 'Text') || (/\/ui3d(?:\/T3D)?$/.test(module) && PRESETS.has(original))) {
        tags.set(binding.name.text, original === 'Text' ? 'raw' : 'preset');
        if (checker) importedSymbols.set(binding.name.text, checker.getSymbolAtLocation(binding.name));
      }
    }
    if (/\/ui3d\/T3D$/.test(module) && statement.importClause?.name) {
      const binding = statement.importClause.name;
      tags.set(binding.text, 'preset');
      if (checker) importedSymbols.set(binding.text, checker.getSymbolAtLocation(binding));
    }
  }
  // Fresh aliases also avoid shadowed bindings from an existing helper import.
  const textAlias = unique('GameLocalizedText');
  const messageAlias = unique('GameLocalizedMessage');
  let needText = false, needMessage = false;
  const edit = (start, end, text) => edits.push({ start, end, text });
  const report = (node, category, details = {}) => {
    const opening = ts.isJsxElement(node) ? node.openingElement : ts.isJsxOpeningElement(node) ? node : undefined;
    const component = opening?.tagName.getText(tree);
    unsupported.push({ file: slash(fileName), line: tree.getLineAndCharacterOfPosition(node.getStart(tree)).line + 1,
      category, component, kind: tags.get(component), expression: node.getText(tree).slice(0, 220), ...details });
  };

  function symbolDeclarations(node) {
    let symbol = checker?.getSymbolAtLocation(node);
    if (symbol && (symbol.flags & ts.SymbolFlags.Alias)) symbol = checker.getAliasedSymbol(symbol);
    return symbol?.declarations ?? [];
  }
  function staticData(node, seen = new Set()) {
    node = unwrap(node);
    if (!node || seen.has(node)) return false;
    const next = new Set(seen).add(node);
    if (ts.isArrayLiteralExpression(node)) return node.elements.length > 0 && node.elements.every(element => staticData(element, next));
    if (ts.isObjectLiteralExpression(node)) {
      return node.properties.length > 0 && node.properties.every(property => {
        if (!ts.isPropertyAssignment(property) || ts.isComputedPropertyName(property.name)) return false;
        const field = property.name.text;
        // Non-copy fields (images, IDs, numbers) are never translated or evaluated.
        return !UI_FIELDS.has(field) || literalCopy(property.initializer);
      });
    }
    if (ts.isIdentifier(node)) return symbolDeclarations(node).some(declaration =>
      ts.isVariableDeclaration(declaration) && declaration.parent.flags & ts.NodeFlags.Const && staticData(declaration.initializer, next));
    return false;
  }
  function catalogReceiver(node, seen = new Set()) {
    node = unwrap(node);
    if (!node || seen.has(node)) return false;
    const next = new Set(seen).add(node);
    if (checker) {
      const type = checker.getTypeAtLocation(node);
      const parts = type.isUnion() ? type.types.filter(part => !(part.flags & (ts.TypeFlags.Null | ts.TypeFlags.Undefined))) : [type];
      if (parts.length && parts.every(part => {
        const symbol = part.aliasSymbol ?? part.getSymbol();
        return symbol && CATALOG_TYPES.has(symbol.name) && symbol.declarations?.length
          && symbol.declarations.every(declaration => /\/src\/data\//.test(slash(declaration.getSourceFile().fileName)));
      })) return true;
    }
    if (staticData(node)) return true;
    if (ts.isElementAccessExpression(node)) return catalogReceiver(node.expression, next);
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) && ['find', 'filter', 'slice', 'map'].includes(node.expression.name.text)) {
      // map can synthesize user data, so only permit the identity map.
      if (node.expression.name.text === 'map') return false;
      return catalogReceiver(node.expression.expression, next);
    }
    if (ts.isIdentifier(node)) return symbolDeclarations(node).some(declaration => {
      if (ts.isVariableDeclaration(declaration) && declaration.parent.flags & ts.NodeFlags.Const) return catalogReceiver(declaration.initializer, next);
      if (ts.isParameter(declaration)) {
        const fn = declaration.parent, call = fn.parent;
        return (ts.isArrowFunction(fn) || ts.isFunctionExpression(fn)) && fn.parameters[0] === declaration && ts.isCallExpression(call)
          && call.arguments[0] === fn && ts.isPropertyAccessExpression(call.expression) && call.expression.name.text === 'map'
          && catalogReceiver(call.expression.expression, next);
      }
      return false;
    });
    return false;
  }
  function trustedField(node) {
    node = unwrap(node);
    if (!checker || !node || !ts.isPropertyAccessExpression(node) || !UI_FIELDS.has(node.name.text) || !catalogReceiver(node.expression)) return false;
    // Require actual literal property declarations, never a broad string interface alone.
    const declarations = symbolDeclarations(node.name);
    if (node.name.text === 'name' && declarations.some(declaration => !/\/src\/data\//.test(slash(declaration.getSourceFile().fileName)))) return false;
    if (node.name.text === 'body' && declarations.some(declaration => !/\/src\/data\//.test(slash(declaration.getSourceFile().fileName)))) return false;
    return declarations.length > 0 && declarations.every(declaration => {
      if (ts.isPropertyAssignment(declaration)) return literalCopy(declaration.initializer);
      // Catalog array annotations erase literal property symbols; container provenance above is still required.
      return ts.isPropertySignature(declaration) && /\/src\/data\//.test(slash(declaration.getSourceFile().fileName));
    });
  }
  function literalCopy(node) {
    node = unwrap(node);
    if (!node) return false;
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return true;
    return ts.isConditionalExpression(node) && literalCopy(node.whenTrue) && literalCopy(node.whenFalse);
  }
  function trustedValue(node) {
    node = unwrap(node);
    if (!node) return false;
    if (trustedField(node)) return true;
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text === '' || (known(node.text) && !['s', 'es', 'y', 'ies'].includes(node.text));
    if (ts.isConditionalExpression(node)) return trustedValue(node.whenTrue) && trustedValue(node.whenFalse);
    if (ts.isBinaryExpression(node) && [ts.SyntaxKind.QuestionQuestionToken, ts.SyntaxKind.BarBarToken].includes(node.operatorToken.kind)) return trustedValue(node.left) && trustedValue(node.right);
    return ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)
      && ['toUpperCase', 'toLowerCase'].includes(node.expression.name.text) && trustedValue(node.expression.expression);
  }
  function scalar(node, numericOnly = false) {
    node = unwrap(node);
    if (!node) return false;
    if (ts.isNumericLiteral(node)) return true;
    if (numericOnly && ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)
      && ['toFixed', 'toPrecision', 'toExponential', 'toLocaleString'].includes(node.expression.name.text)
      && scalar(node.expression.expression, true)) return true;
    if (!numericOnly && (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node))) return true;
    if (!checker) return false;
    const type = checker.getTypeAtLocation(node);
    const types = type.isUnion() ? type.types : [type];
    return types.length > 0 && types.every(part => !!(part.flags & (ts.TypeFlags.NumberLike | (numericOnly ? 0 : ts.TypeFlags.StringLike))));
  }
  function scalarChild(node) {
    if (scalar(node)) return true;
    if (!checker) return false;
    const type = checker.getTypeAtLocation(node);
    const types = type.isUnion() ? type.types : [type];
    return types.length > 0 && types.every(part => !!(part.flags & (ts.TypeFlags.NumberLike | ts.TypeFlags.StringLike | ts.TypeFlags.Null | ts.TypeFlags.Undefined | ts.TypeFlags.BooleanLike)));
  }
  function message(key, values, translateValues = []) {
    needMessage = true;
    key = normalize(key);
    if (!options.canonicalKeys?.has(key)) key = options.keyLookup?.get(key.toLowerCase()) ?? key;
    const properties = values.map((value, index) => `v${index + 1}: (${value})`).join(', ');
    const translated = translateValues.length ? ` translateValues={${JSON.stringify(translateValues)}}` : '';
    return `<${messageAlias} message={${JSON.stringify(key)}} values={{${properties}}}${translated} />`;
  }
  function analyze(node) {
    node = unwrap(node);
    if (!node) return { safe: true, copy: false, replacements: [] };
    if (reviewed.has(node.getText(tree))) return { safe: true, copy: true, replacements: [], trusted: 1 };
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
      const copy = /[a-z]/i.test(node.text);
      return { safe: !copy || known(node.text), copy, replacements: [], reason: 'missing-catalog-key' };
    }
    if (ts.isConditionalExpression(node)) {
      const yes = analyze(node.whenTrue), no = analyze(node.whenFalse);
      return { safe: yes.safe && no.safe, copy: yes.copy || no.copy, replacements: [...yes.replacements, ...no.replacements],
        trusted: (yes.trusted ?? 0) + (no.trusted ?? 0), reason: !yes.safe ? yes.reason : no.reason,
        constructedKey: !yes.safe ? yes.constructedKey : no.constructedKey };
    }
    if (ts.isTemplateExpression(node)) {
      let key = node.head.text;
      node.templateSpans.forEach((span, i) => { key += `{{v${i + 1}}}` + span.literal.text; });
      if (!/[a-z]/i.test(key.replace(/{{v\d+}}/g, ''))) return { safe: true, copy: false, replacements: [] };
      const scalarValues = node.templateSpans.every(span => scalar(span.expression));
      const safe = known(key) && scalarValues;
      const translateValues = node.templateSpans.flatMap((span, index) => trustedValue(span.expression) ? [`v${index + 1}`] : []);
      return { safe, copy: true, replacements: safe ? [{ node, key, values: node.templateSpans.map(span => span.expression.getText(tree)), translateValues }] : [],
        constructedKey: scalarValues && !known(key) ? normalize(key) : undefined,
        reason: known(key) ? 'non-scalar-template-interpolation' : 'missing-template-key' };
    }
    if (trustedField(node)) return { safe: true, copy: true, replacements: [], trusted: 1 };
    if (scalar(node, true)) return { safe: true, copy: false, replacements: [] };
    return { safe: false, copy: true, replacements: [], reason: ts.isPropertyAccessExpression(node) && USER_FIELDS.test(node.name.text) ? 'player-or-identity-data' : ts.isPropertyAccessExpression(node) && UI_FIELDS.has(node.name.text) ? 'unproven-catalog-field' : 'dynamic-expression' };
  }
  function visit(node) {
    if (ts.isJsxSelfClosingElement(node) && ts.isIdentifier(node.tagName) && messageTags.has(node.tagName.text)
      && (!checker || checker.getSymbolAtLocation(node.tagName) === messageTags.get(node.tagName.text))) {
      const attrs = node.attributes.properties;
      const value = attrs.find(attr => ts.isJsxAttribute(attr) && attr.name.text === 'values')?.initializer;
      const existing = attrs.find(attr => ts.isJsxAttribute(attr) && attr.name.text === 'translateValues');
      const object = value && ts.isJsxExpression(value) && unwrap(value.expression);
      const previous = existing?.initializer && ts.isJsxExpression(existing.initializer) && existing.initializer.expression;
      if (object && ts.isObjectLiteralExpression(object) && (!existing || (previous && ts.isArrayLiteralExpression(previous) && previous.elements.every(ts.isStringLiteral)))) {
        const approved = previous ? previous.elements.map(item => item.text) : [];
        const added = object.properties.filter(ts.isPropertyAssignment).filter(prop => trustedValue(prop.initializer)).map(prop => prop.name.text).filter(key => !approved.includes(key));
        if (added.length) {
          const attribute = `translateValues={${JSON.stringify([...approved, ...added])}}`;
          if (existing) edit(existing.getStart(tree), existing.end, attribute);
          else edit(node.tagName.end, node.tagName.end, ' ' + attribute);
          counts.trustedSlots = (counts.trustedSlots ?? 0) + added.length;
        }
      }
    }
    if (ts.isJsxElement(node)) {
      const opening = node.openingElement, tag = opening.tagName;
      const kind = ts.isIdentifier(tag) && tags.get(tag.text);
      const bound = checker ? checker.getSymbolAtLocation(tag) === importedSymbols.get(tag.text) : !localBindings.has(tag.text);
      if (kind && bound) processElement(node, kind);
    }
    ts.forEachChild(node, visit);
  }
  function processElement(node, kind) {
    counts[kind === 'raw' ? 'examinedRawText' : 'examinedPresets']++;
    const opening = node.openingElement;
    const attributes = opening.attributes.properties;
    const localize = attributes.find(attribute => ts.isJsxAttribute(attribute) && attribute.name.getText(tree) === 'localize');
    if (localize) { counts.alreadyOptedIn++; return; }
    if (attributes.some(ts.isJsxSpreadAttribute)) { report(opening, 'spread-props-may-override-children'); return; }
    if (attributes.some(attribute => ts.isJsxAttribute(attribute) && ['children', 'dangerouslySetInnerHTML'].includes(attribute.name.getText(tree)))) { report(opening, 'children-prop'); return; }
    const children = node.children.filter(child => !(ts.isJsxText(child) && !jsxText(child)) && !(ts.isJsxExpression(child) && !child.expression));
    if (!children.length) return;
    if (children.some(child => !ts.isJsxText(child) && !ts.isJsxExpression(child))) { report(node, 'nested-elements-preserved'); return; }
    const parts = children.map(child => ts.isJsxText(child)
      ? { safe: !/[a-z]/i.test(jsxText(child)) || known(jsxText(child)), copy: /[a-z]/i.test(jsxText(child)), replacements: [], reason: 'missing-catalog-key' }
      : analyze(child.expression));
    let fragment;
    if (children.length > 1 && children.some(ts.isJsxText) && children.some(ts.isJsxExpression)) {
      let key = '', values = [], numeric = true, translateValues = [];
      for (const child of children) {
        if (ts.isJsxText(child)) key += jsxText(child);
        else if (child.expression && (ts.isStringLiteral(child.expression) || ts.isNoSubstitutionTemplateLiteral(child.expression))) key += child.expression.text;
        else if (child.expression && scalarChild(child.expression)) {
          values.push(child.expression.getText(tree)); key += `{{v${values.length}}}`;
          if (trustedValue(child.expression)) translateValues.push(`v${values.length}`);
        }
        else numeric = false;
      }
      if (numeric && values.length && /[a-z]/i.test(key.replace(/{{v\d+}}/g, ''))) {
        if (known(key)) fragment = { key, values, translateValues };
        else { report(node, 'numeric-fragment-missing-template-key', { constructedKey: normalize(key) }); return; }
      }
    }
    // Translating each part can reorder words incorrectly or translate a player fragment.
    if (!fragment && children.length > 1) { report(node, 'mixed-jsx-fragments'); return; }
    if (!fragment && parts.some(part => !part.safe)) {
      const part = parts.find(part => !part.safe);
      if (part.reason === 'player-or-identity-data') counts.preservedUserData++;
      report(node, part.reason, part.constructedKey ? { constructedKey: part.constructedKey } : {}); return;
    }
    if (!fragment && !parts.some(part => part.copy)) return;
    if (kind === 'raw') {
      needText = true;
      edit(opening.tagName.getStart(tree), opening.tagName.end, textAlias);
      edit(node.closingElement.tagName.getStart(tree), node.closingElement.tagName.end, textAlias);
      counts.rawText++;
    }
    edit(opening.tagName.end, opening.tagName.end, ' localize');
    counts.optedIn++;
    proposals.push({ line: tree.getLineAndCharacterOfPosition(opening.getStart(tree)).line + 1,
      component: opening.tagName.getText(tree), kind, expression: node.getText(tree).slice(0, 220),
      ...(fragment ? { constructedKey: normalize(fragment.key) } : {}),
    });
    if (fragment) {
      edit(opening.end, node.closingElement.getStart(tree), message(fragment.key, fragment.values, fragment.translateValues));
      counts.numericFragments++;
    } else for (const part of parts) {
      counts.trustedFields += part.trusted ?? 0;
      for (const replacement of part.replacements) {
        edit(replacement.node.getStart(tree), replacement.node.end, message(replacement.key, replacement.values, replacement.translateValues));
        counts.templates++;
      }
    }
  }
  visit(tree);
  const imports = [];
  if (needText) imports.push(`LocalizedText as ${textAlias}`);
  if (needMessage) imports.push(`LocalizedMessage as ${messageAlias}`);
  if (imports.length) {
    const directory = options.i18nDirectory ?? path.resolve(path.dirname(fileName), '../i18n');
    let relative = slash(path.relative(path.dirname(fileName), path.join(directory, 'LocalizedText')));
    if (!relative.startsWith('.')) relative = './' + relative;
    const statements = tree.statements.filter(ts.isImportDeclaration);
    const offset = statements.length ? statements[statements.length - 1].end : source.startsWith('#!') ? source.indexOf('\n') + 1 : 0;
    edit(offset, offset, `\nimport { ${imports.join(', ')} } from ${JSON.stringify(relative)};\n`);
  }
  let output = source, boundary = source.length + 1;
  for (const change of edits.sort((a, b) => b.start - a.start || b.end - a.end)) {
    if (change.end > boundary) throw new Error(`Overlapping edits in ${fileName}`);
    output = output.slice(0, change.start) + change.text + output.slice(change.end);
    boundary = change.start;
  }
  const parsed = ts.createSourceFile(fileName, output, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  if (parsed.parseDiagnostics.length) throw new Error(`Refusing invalid TSX: ${fileName}: ${parsed.parseDiagnostics.map(d => ts.flattenDiagnosticMessageText(d.messageText, ' ')).join('; ')}`);
  return { output, counts, unsupported, proposals };
}

function run(argv = process.argv.slice(2)) {
  const allowed = new Set(['--write', '--dry-run', '--json', '--record-messages']);
  for (const arg of argv) if (!allowed.has(arg)) throw new Error(`Unknown option ${arg}. Use --dry-run [--json] or --write.`);
  if (argv.includes('--write') && argv.includes('--dry-run')) throw new Error('Choose --write or --dry-run, not both.');
  const root = path.resolve(__dirname, '..');
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'src/i18n/source-manifest.json'), 'utf8'));
  const keys = new Set(manifest.map(entry => normalize(entry.key).toLowerCase()));
  const canonicalKeys = new Set(manifest.map(entry => normalize(entry.key)));
  // Existing hand-curated keys can include templates absent from the source audit.
  for (const key of Object.keys(readCommonCatalogs(root).en)) {
    keys.add(normalize(key).toLowerCase());
    canonicalKeys.add(normalize(key));
  }
  const keyLookup = new Map([...canonicalKeys].map(key => [key.toLowerCase(), key]));
  const configPath = ts.findConfigFile(root, ts.sys.fileExists);
  if (!configPath) throw new Error('Missing tsconfig.json');
  const config = ts.readConfigFile(configPath, ts.sys.readFile);
  if (config.error) throw new Error(ts.flattenDiagnosticMessageText(config.error.messageText, ' '));
  const parsed = ts.parseJsonConfigFileContent(config.config, ts.sys, root);
  const program = ts.createProgram(parsed.fileNames, { ...parsed.options, noEmit: true });
  const checker = program.getTypeChecker();
  const changes = [], unsupported = [], counts = {};
  const excluded = [];
  for (const tree of program.getSourceFiles()) {
    const relative = slash(path.relative(root, tree.fileName));
    if (!/^src\/(components|screens|navigation)\/.+\.tsx$/.test(relative) || /(?:\.test\.|\/ui3d\/)/.test(relative)) continue;
    if (/(?:^|\/)(?:OnboardingScreen|LanguagePicker|GameLanguageSelector)\.tsx$/.test(relative)) { excluded.push(relative); continue; }
    const result = transformSource(tree.text, tree.fileName, { sourceFile: tree, checker, keys, canonicalKeys, keyLookup, i18nDirectory: path.join(root, 'src/i18n') });
    for (const [key, value] of Object.entries(result.counts)) counts[key] = (counts[key] ?? 0) + value;
    unsupported.push(...result.unsupported.map(item => ({ ...item, file: relative })));
    if (result.output !== tree.text) changes.push({ file: tree.fileName, relative, before: tree.text, after: result.output, counts: result.counts, proposals: result.proposals });
  }
  // Abort if the shared tree changed during analysis. Run writes after workers finish.
  if (argv.includes('--record-messages')) {
    const recorded = new Map(manifest.map(entry => [entry.key, entry]));
    for (const item of unsupported) if (item.constructedKey && !recorded.has(item.constructedKey)) {
      recorded.set(item.constructedKey, { key: item.constructedKey, template: true, refs: [`${item.file}:${item.line}`] });
    }
    fs.writeFileSync(path.join(root, 'src/i18n/source-manifest.json'), JSON.stringify([...recorded.values()].sort((a, b) => a.key.localeCompare(b.key, 'en')), null, 2) + '\n');
  }
  if (argv.includes('--write')) {
    for (const change of changes) if (fs.readFileSync(change.file, 'utf8') !== change.before) throw new Error(`Source changed during analysis: ${change.relative}; rerun.`);
    for (const change of changes) fs.writeFileSync(change.file, change.after);
  }
  const categories = {};
  for (const item of unsupported) categories[item.category] = (categories[item.category] ?? 0) + 1;
  const report = { mode: argv.includes('--write') ? 'write' : 'dry-run', files: changes.length, counts, categories, excluded,
    changes: changes.map(change => ({ file: change.relative, counts: change.counts, proposals: change.proposals })), unsupported };
  if (argv.includes('--json')) console.log(JSON.stringify(report, null, 2));
  else {
    console.log(JSON.stringify({ mode: report.mode, files: report.files, counts, categories, excluded }, null, 2));
    for (const category of Object.keys(categories)) {
      console.log(`\n${category} (${categories[category]}):`);
      for (const item of unsupported.filter(item => item.category === category).slice(0, 5)) console.log(`  ${item.file}:${item.line} ${item.expression.replace(/\s+/g, ' ')}`);
    }
    console.log('\nUse --json for every location. No files change unless --write is explicit.');
  }
  return report;
}

module.exports = { transformSource, run };
if (require.main === module) run();
