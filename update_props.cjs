const fs = require('fs');
let text = fs.readFileSync('f:/Projects/BusinessEmpire/src/screens/PropertiesScreen.tsx', 'utf8');

const regex1 = /const ownedProperties\s*=\s*useGameStore\(s => s\.ownedProperties\);/;
const replace1 = `const ownedProperties = useGameStore(s => s.ownedProperties);
  const activeAdCampaigns = useGameStore(s => (s as any).activeAdCampaigns || {});
  const now = useGameStore(s => s.lastTickTime);`;

const regex2 = /\{isOwned && \([\s\S]*?refurbishProperty\(def\.id\)\}[\s\S]*?<\/View>\s*\)\}/;
const replace2 = `{isOwned && (() => {
              const campaignEndsAt = activeAdCampaigns[def.id] || 0;
              const hasAd = campaignEndsAt > now;
              const adRemaining = Math.max(0, Math.ceil((campaignEndsAt - now) / 1000));
              return (
                <View style={{ flexDirection: 'row', gap: 8, marginBottom: 8, marginTop: 4 }}>
                  <Btn3D
                    label={hasAd ? \`Ads Active (\${adRemaining}s)\` : "Run Ads (1m)"}
                    material={hasAd ? "green" : "teal"}
                    size="sm"
                    style={{ flex: 1 }}
                    muted={hasAd}
                    onPress={() => {
                      const ok = (useGameStore.getState() as any).runAdCampaign(def.id);
                      if (ok) {
                        toast.show({ variant: 'success', title: 'Ad Campaign Started', subtitle: 'Property income x1.5 for 1 minute' });
                      } else {
                        toast.show({ variant: 'error', title: 'Cannot Run Ads', subtitle: 'Not enough cash' });
                      }
                    }}
                  />
                  <Btn3D
                    label="Refurbish"
                    material="gold"
                    size="sm"
                    style={{ flex: 1 }}
                    muted={((owned as any).condition ?? 100) >= 100}
                    onPress={() => {
                      const ok = (useGameStore.getState() as any).refurbishProperty(def.id);
                      if (ok) {
                        toast.show({ variant: 'success', title: 'Refurbished', subtitle: 'Property restored to 100% condition' });
                      } else {
                        toast.show({ variant: 'error', title: 'Cannot Refurbish', subtitle: 'Not enough cash' });
                      }
                    }}
                  />
                </View>
              );
            })()}`;

if (regex1.test(text) && regex2.test(text)) {
    text = text.replace(regex1, replace1).replace(regex2, replace2);
    fs.writeFileSync('f:/Projects/BusinessEmpire/src/screens/PropertiesScreen.tsx', text, 'utf8');
    console.log("Successfully updated PropertiesScreen");
} else {
    console.log("Could not find targets via regex");
}
