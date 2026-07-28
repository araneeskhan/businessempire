import re

filename = r'f:\Projects\BusinessEmpire\src\screens\FinanceScreen.tsx'

with open(filename, 'r', encoding='utf-8') as f:
    content = f.read()

# 1. Update activeCard & availCard to CREAM CARD
content = re.sub(
    r'activeCard:\s*\{\s*borderRadius: 12,\s*borderWidth: 1.5,\s*borderColor: \'#E2E8F0\',\s*borderBottomWidth: 4,\s*borderBottomColor: \'#CBD5E1\',\s*backgroundColor: \'#FFFFFF\',\s*overflow: \'hidden\'\s*\}',
    "activeCard: { borderRadius: 12, borderWidth: 1.5, borderColor: '#D4C5B0', borderBottomWidth: 4, borderBottomColor: '#BCAFA0', backgroundColor: '#FFF5E4', overflow: 'hidden' }",
    content
)

content = re.sub(
    r'availCard:\s*\{\s*flexDirection: \'row\',\s*borderRadius: 12,\s*borderWidth: 1.5,\s*borderColor: \'#E2E8F0\',\s*borderBottomWidth: 4,\s*borderBottomColor: \'#CBD5E1\',\s*backgroundColor: \'#FFFFFF\',\s*overflow: \'hidden\'\s*\}',
    "availCard: { flexDirection: 'row', borderRadius: 12, borderWidth: 1.5, borderColor: '#D4C5B0', borderBottomWidth: 4, borderBottomColor: '#BCAFA0', backgroundColor: '#FFF5E4', overflow: 'hidden' }",
    content
)

# 2. Update hx.txRow to CREAM CARD
content = re.sub(
    r'txRow:\s*\{\s*flexDirection:\s*\'row\',\s*alignItems:\s*\'center\',\s*gap:\s*SP\[3\],\s*paddingHorizontal:\s*SP\[4\],\s*paddingVertical:\s*SP\[3\],\s*\}',
    "txRow: {\n    flexDirection: 'row', alignItems: 'center', gap: SP[3],\n    paddingHorizontal: SP[4], paddingVertical: SP[3],\n    borderRadius: 12, borderWidth: 1.5, borderColor: '#D4C5B0', borderBottomWidth: 4, borderBottomColor: '#BCAFA0', backgroundColor: '#FFF5E4', marginBottom: 8\n  }",
    content
)

# 3. Replace all font properties with Nunito equivalents.
# We will just replace `fontSize: TY.*, fontWeight: TY.w900` with `fontFamily: 'Nunito_900Black', fontSize: ...`
# Actually, since it's a huge file, a simpler way is to replace the occurrences of `fontWeight: TY.w900 as any` and so on, but it's tricky to do correctly with regex.

with open(filename, 'w', encoding='utf-8') as f:
    f.write(content)

print("Updated FinanceScreen")
