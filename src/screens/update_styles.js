const fs = require('fs');

const files = [
  'f:/Projects/BusinessEmpire/src/screens/CrimeScreen.tsx',
  'f:/Projects/BusinessEmpire/src/screens/FinanceScreen.tsx',
  'f:/Projects/BusinessEmpire/src/screens/LegalScreen.tsx'
];

for (const file of files) {
  if (!fs.existsSync(file)) continue;
  let content = fs.readFileSync(file, 'utf-8');

  // Remove GlowBlob imports and elements
  content = content.replace(/import\s*\{\s*GlowBlob\s*\}\s*from\s*['"][^'"]+['"];?/g, '');
  content = content.replace(/import\s+GlowBlob\s+from\s*['"][^'"]+['"];?/g, '');
  content = content.replace(/<GlowBlob[^>]*\/>/g, '');
  content = content.replace(/<GlowBlob[^>]*>[\s\S]*?<\/GlowBlob>/g, '');
  
  // Also remove blur imports
  content = content.replace(/import\s*\{\s*BlurView\s*\}\s*from\s*['"]expo-blur['"];?/g, '');

  // 1. Process container backgrounds
  content = content.replace(/backgroundColor:\s*theme\.colors\.bg\.base/g, "backgroundColor: '#2D3A5C'");
  content = content.replace(/backgroundColor:\s*['"]#1C1D2E['"]/gi, "backgroundColor: '#2D3A5C'");
  
  // 2. Process all style objects
  // This is a naive but effective replace for typical glass values
  
  // Dark translucent background -> solid white
  content = content.replace(/backgroundColor:\s*['"]rgba\(\s*28\s*,\s*29\s*,\s*46\s*,\s*0\.[0-9]+\)['"]/g, "backgroundColor: '#FFFFFF'");
  // White translucent background -> solid white
  content = content.replace(/backgroundColor:\s*['"]rgba\(\s*255\s*,\s*255\s*,\s*255\s*,\s*0\.[0-9]+\)['"]/g, "backgroundColor: '#FFFFFF'");
  
  // Translucent white borders -> solid grey border
  content = content.replace(/borderColor:\s*['"]rgba\(\s*255\s*,\s*255\s*,\s*255\s*,\s*0\.[0-9]+\)['"]/g, "borderColor: '#E2E8F0'");
  
  // Add bottom border to cards (we assume anything with backgroundColor: '#FFFFFF' and borderRadius could be a card, but we need to target specific names or add borders to existing borders)
  // Let's find common card style names
  const cardNames = ['heroCard', 'glassCard', 'card', 'itemCard', 'sectionCard', 'statCard', 'crimeCard', 'businessCard', 'stockCard', 'bankCard', 'loanCard', 'lawyerCard', 'courtCard', 'prisonCard', 'assetCard', 'container'];
  
  for (const name of cardNames) {
    const regex = new RegExp(`(${name}\\s*:\\s*\\{[^}]*?)(\\})`, 'g');
    content = content.replace(regex, (match, p1, p2) => {
      // Don't add borders to root container
      if (name === 'container') {
        if (!p1.includes('backgroundColor:')) {
           return p1 + "backgroundColor: '#2D3A5C',\n" + p2;
        }
        return match;
      }
      
      let res = p1;
      if (!res.includes('backgroundColor:')) {
         res += "backgroundColor: '#FFFFFF',\n";
      }
      if (!res.includes('borderWidth:')) {
         res += "borderWidth: 1.5,\n";
      }
      if (!res.includes('borderColor:')) {
         res += "borderColor: '#E2E8F0',\n";
      }
      if (!res.includes('borderBottomWidth:')) {
         res += "borderBottomWidth: 4,\n";
      }
      if (!res.includes('borderBottomColor:')) {
         res += "borderBottomColor: '#CBD5E1',\n";
      }
      return res + p2;
    });
  }

  // 3. Fonts
  const fontMap = {
    '100': 'Nunito_400Regular',
    '200': 'Nunito_400Regular',
    '300': 'Nunito_400Regular',
    '400': 'Nunito_400Regular',
    '500': 'Nunito_500Medium',
    '600': 'Nunito_600SemiBold',
    '700': 'Nunito_700Bold',
    'bold': 'Nunito_700Bold',
    '800': 'Nunito_800ExtraBold',
    '900': 'Nunito_900Black',
  };

  // Process any object property ending in 'Text', 'Title', 'Label', 'Value', 'Header', 'Subtitle', 'Description'
  const textNames = ['text', 'title', 'subtitle', 'description', 'label', 'value', 'header', 'eyebrow', 'name', 'amount', 'price', 'percentage', 'status', 'level', 'xp'];
  
  const textRegex = new RegExp(`([a-zA-Z0-9_]*(${textNames.join('|')})[a-zA-Z0-9_]*\\s*:\\s*\\{[^}]*?)(\\})`, 'gi');
  content = content.replace(textRegex, (match, p1, p2, p3) => {
    let res = p1;
    // Extract fontWeight if present
    let fwMatch = res.match(/fontWeight:\s*['"]([^'"]+)['"]/);
    let fontFamily = "'Nunito_400Regular'";
    
    if (fwMatch) {
       let fw = fwMatch[1].toLowerCase();
       if (fontMap[fw]) fontFamily = `'${fontMap[fw]}'`;
       // Remove fontWeight
       res = res.replace(/fontWeight:\s*['"][^'"]+['"],?/g, '');
    } else {
       if (res.includes('bold')) {
          fontFamily = "'Nunito_700Bold'";
       }
    }
    
    if (!res.includes('fontFamily:')) {
       res += `fontFamily: ${fontFamily},\n`;
    }
    
    // Set colors
    if (res.includes('color:') && res.includes('rgba(255, 255, 255')) {
       if (p1.toLowerCase().includes('eyebrow') || p1.toLowerCase().includes('header') || p1.toLowerCase().includes('title')) {
          res = res.replace(/color:\s*['"]rgba\(255,\s*255,\s*255,\s*[0-9.]+['"]/g, "color: '#FFFFFF'");
       } else {
          res = res.replace(/color:\s*['"]rgba\(255,\s*255,\s*255,\s*[0-9.]+['"]/g, "color: '#1E293B'");
       }
    }
    
    return res + p3;
  });

  fs.writeFileSync(file, content, 'utf-8');
}

console.log("Done");
