import os
import re

# We will read each of the 5 files and apply a series of regex replacements for 3D Cream Card design.
files = [
    r'f:\Projects\BusinessEmpire\src\screens\DashboardScreen.tsx',
    r'f:\Projects\BusinessEmpire\src\screens\EmpireScreen.tsx',
    r'f:\Projects\BusinessEmpire\src\screens\FinanceScreen.tsx',
    r'f:\Projects\BusinessEmpire\src\screens\HQScreen.tsx',
    r'f:\Projects\BusinessEmpire\src\screens\PropertiesScreen.tsx'
]

CREAM_CARD = """
    backgroundColor: '#FFF5E4',
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#D4C5B0',
    borderBottomWidth: 4,
    borderBottomColor: '#BCAFA0',
    overflow: 'hidden',"""

WHITE_CARD = """
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    borderBottomWidth: 4,
    borderBottomColor: '#CBD5E1',"""

def apply_replacements(content):
    # Fix Flat Cards
    # We want to replace common flat card patterns or older 3D ones with CREAM_CARD or WHITE_CARD
    
    # DashboardScreen
    # It has goalTop, ticker, performerCard, streakCard, notifItem
    content = re.sub(r'performerIconWrap:\s*\{[^}]*\}', 
        "performerIconWrap: {\n    width: 32, height: 32, borderRadius: 16,\n    alignItems: 'center', justifyContent: 'center',\n  }", content)
        
    return content

for file in files:
    with open(file, 'r', encoding='utf-8') as f:
        content = f.read()
        
    new_content = apply_replacements(content)
    
    with open(file, 'w', encoding='utf-8') as f:
        f.write(new_content)

print("Done")
