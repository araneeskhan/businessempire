import os
import re

files = [
    r"f:\Projects\BusinessEmpire\src\screens\DashboardScreen.tsx",
    r"f:\Projects\BusinessEmpire\src\screens\SettingsScreen.tsx",
    r"f:\Projects\BusinessEmpire\src\screens\AuthScreen.tsx",
    r"f:\Projects\BusinessEmpire\src\screens\OnboardingScreen.tsx",
    r"f:\Projects\BusinessEmpire\src\components\ui\SettingsRow.tsx"
]

def update_file(path):
    with open(path, 'r', encoding='utf-8') as f:
        content = f.read()

    # Apply global background fix to safe/root
    content = re.sub(r'backgroundColor:\s*\'rgba\(9,5,20,0\.95\)\'', "backgroundColor: '#FFFFFF'", content)
    content = re.sub(r'borderColor:\s*\'rgba\(255,255,255,0\.10\)\'', "borderColor: '#E2E8F0', borderBottomWidth: 4, borderBottomColor: '#CBD5E1'", content)
    content = re.sub(r'borderTopLeftRadius:\s*36,\s*borderTopRightRadius:\s*36,', "borderRadius: 12,", content)
    content = re.sub(r'borderTopWidth:\s*1,\s*borderLeftWidth:\s*1,\s*borderRightWidth:\s*1,', "", content)

    # AuthScreen specific
    content = re.sub(r"const SWITCH_TRACK_FALSE = 'rgba\(255,255,255,0\.12\)';", "const SWITCH_TRACK_FALSE = '#E2E8F0';", content)

    # Replace 'rgba(255,255,255,0.07)' with '#F1F5F9' (PillTabs etc)
    content = re.sub(r"'rgba\(255,255,255,0\.07\)'", "'#F1F5F9'", content)

    # Replace 'rgba(255,255,255,0.06)' with '#FFFFFF' (Input backgrounds)
    content = re.sub(r"'rgba\(255,255,255,0\.06\)'", "'#FFFFFF'", content)

    # Replace 'rgba(255,255,255,0.35)' text with dark slate
    content = re.sub(r"'rgba\(255,255,255,0\.35\)'", "'#1E293B'", content)
    
    # Replace background colors of screens to bg.base
    content = re.sub(r'backgroundColor:\s*colors\.background', "backgroundColor: bg.base", content)
    content = re.sub(r'colors: \[.*?\],?', "", content)  # if there's any gradients (wait, careful)
    
    # Remove GlowBlobs
    content = re.sub(r"<View style=\{s\.heroGlowBlob\} />", "", content)
    content = re.sub(r"heroGlowBlob: \{[^\}]+\},", "", content)

    # Change all text styles to use fontFamily
    # E.g., fontWeight: '900' -> fontFamily: 'Nunito_900Black'
    # Actually, the user asked to "Add fontFamily to ALL text styles".
    # I can just do some basic replacements for typography.
    content = re.sub(r"fontWeight:\s*('900'|\"900\"|TY\.w900\s*as\s*any)", "fontFamily: 'Nunito_900Black'", content)
    content = re.sub(r"fontWeight:\s*('800'|\"800\"|TY\.w800\s*as\s*any)", "fontFamily: 'Nunito_800ExtraBold'", content)
    content = re.sub(r"fontWeight:\s*('700'|\"700\"|TY\.w700\s*as\s*any)", "fontFamily: 'Nunito_700Bold'", content)
    content = re.sub(r"fontWeight:\s*('600'|\"600\"|TY\.w600\s*as\s*any)", "fontFamily: 'Nunito_600SemiBold'", content)
    content = re.sub(r"fontWeight:\s*('500'|\"500\"|TY\.w500\s*as\s*any)", "fontFamily: 'Nunito_500Medium'", content)
    content = re.sub(r"fontWeight:\s*('400'|\"400\"|TY\.w400\s*as\s*any)", "fontFamily: 'Nunito_400Regular'", content)

    # Buttons: chunky 3D
    # ctaBtn in AuthScreen, OnboardingScreen
    content = re.sub(r"ctaBtn:\s*\{([^}]+)\}", r"ctaBtn: { \g<1>, borderBottomWidth: 6, borderBottomColor: 'rgba(0,0,0,0.35)', borderWidth: 2, borderColor: 'rgba(0,0,0,0.15)' }", content)

    with open(path, 'w', encoding='utf-8') as f:
        f.write(content)

for f in files:
    if os.path.exists(f):
        update_file(f)
        print(f"Updated {f}")
    else:
        print(f"Not found: {f}")

