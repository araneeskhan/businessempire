import re
with open('src/screens/IndustryScreen.tsx', 'r', encoding='utf-8') as f:
    text = f.read()

import textwrap
replacement = textwrap.dedent('''\
  const inputDef = RAW_MATERIALS[def.inputMaterial];
  const outputDef = FINISHED_GOODS[def.outputGood];

  return (
    <Panel padding={14} headerTone={isActive ? def.material : 'slate'} style={s.mt10}>
      <View style={s.rowBetween}>
        <View style={s.row}>
          <Slot3D size={44} material={isActive ? def.material : 'slate'}
            icon={<Icon3D name={def.glyph} size={22} material={isActive ? def.material : 'slate'} />} />
          <View style={s.shrink}>
            <View style={s.rowCenter}>
              <ValueSm size={15}>{def.name}</ValueSm>
              <Chip label={\LVL \\} material={def.material} />
            </View>
            <Caption size={11} ink={isActive ? 'good' : 'muted'}>
              {isActive ? '● Online & Processing' : '○ Standby / Offline'}
            </Caption>
          </View>
        </View>

        <Btn3D
          label={isActive ? 'Halt' : 'Start'}
          material={isActive ? 'slate' : 'green'}
          size="sm"
          onPress={() => toggleFacility(def.id)}
        />
      </View>

      {isActive && (
        <View style={s.mt10}>
          <View style={s.rowBetween}>
            <Label size={9}>PRODUCTION CYCLE</Label>
            <ValueSm size={10} ink="primary">{Math.max(0, Math.ceil((def.tickDurationMs - (facility?.progressMs || 0)) / 1000))}s</ValueSm>
          </View>
          <Bar3D value={(facility?.progressMs || 0) / def.tickDurationMs} height={8} material={def.material} style={s.mt4} />
        </View>
      )}

      {/* Input Output recipe display */}
      <Well style={s.recipeWell} contentStyle={s.recipeContent}>
        <View style={s.recipeSide}>
          <Label size={9}>INPUT / CYCLE</Label>
          <ValueSm size={12}>{def.inputQtyPerTick * level}× {inputDef?.name}</ValueSm>
        </View>
        <Icon3D name="arrowRight" size={14} material="paper" flat />
        <View style={s.recipeSide}>
          <Label size={9}>OUTPUT / CYCLE</Label>
          <ValueSm size={12} ink="good">{def.outputQtyPerTick * level}× {outputDef?.name}</ValueSm>
        </View>
      </Well>

      {/* Output Route selection */''')

start_str = '        </Panel>\n      );\n    }\n'
end_str = '        {/* Output Route selection */'

start_idx = text.find(start_str)
if start_idx != -1:
    start_idx += len(start_str)
    end_idx = text.find(end_str)
    
    new_text = text[:start_idx] + '\n' + replacement + text[end_idx + len(end_str):]
    with open('src/screens/IndustryScreen.tsx', 'w', encoding='utf-8') as f:
        f.write(new_text)
    print("Done")
else:
    print("Not found")
