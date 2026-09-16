const fs = require('fs');
let text = fs.readFileSync('f:/Projects/BusinessEmpire/src/components/PropertyDetailModal.tsx', 'utf8');

// Add import
const importRegex = /import \{ getPlayerLevel \} from '\.\.\/data\/xp';/;
const importReplacement = `import { getPlayerLevel } from '../data/xp';\nimport { useToast } from './Toast';`;
if (!text.includes("import { useToast }")) {
    text = text.replace(importRegex, importReplacement);
}

// Add hook
const hookRegex = /const propertyId = \(\(props as any\)\.route\?.params\?.propertyId\) \|\| \(\(props as any\)\.propertyId\);/;
const hookReplacement = `const propertyId = ((props as any).route?.params?.propertyId) || ((props as any).propertyId);\n  const toast = useToast();`;
if (!text.includes("const toast = useToast()")) {
    text = text.replace(hookRegex, hookReplacement);
}

// Fix Refurbish
const refurbishRegex = /onPress=\{.*? \(\) => refurbishProperty\(def\.id\)\}/;
const refurbishReplacement = `onPress={() => {
                  const ok = refurbishProperty(def.id);
                  if (ok) {
                    toast.show({ variant: 'success', title: 'Refurbished', subtitle: 'Property restored to 100% condition' });
                  } else {
                    toast.show({ variant: 'error', title: 'Cannot Refurbish', subtitle: 'Not enough cash' });
                  }
                }}`;
text = text.replace(refurbishRegex, refurbishReplacement);

// Fix Ad Campaign
const adRegex = /onPress=\{.*? \(\) => runAdCampaign\(def\.id\)\}/;
const adReplacement = `onPress={() => {
                    const ok = runAdCampaign(def.id);
                    if (ok) {
                      toast.show({ variant: 'success', title: 'Ad Campaign Launched', subtitle: 'Income tripled for 1 minute!' });
                    } else {
                      toast.show({ variant: 'error', title: 'Cannot Launch Ads', subtitle: 'Not enough cash' });
                    }
                }}`;
text = text.replace(adRegex, adReplacement);


fs.writeFileSync('f:/Projects/BusinessEmpire/src/components/PropertyDetailModal.tsx', text, 'utf8');
console.log("Fixed Refurbish and Ad Campaign toasts in PropertyDetailModal");
