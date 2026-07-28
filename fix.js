const fs = require('fs');

const processFile = (filepath) => {
    let content = fs.readFileSync(filepath, 'utf-8');

    const replacer = (match, tag) => {
        let newTag = tag;
        
        let disabledMatch = newTag.match(/disabled=\{([^}]+)\}/);
        let disabledExpr = disabledMatch ? disabledMatch[1] : null;
        
        // Remove cost, variant, icon props - replace up to the next prop or end of tag
        newTag = newTag.replace(/\bcost=\{[\s\S]*?\}(?=\s+\w+=|\s*$)/g, '');
        newTag = newTag.replace(/\bvariant="[^"]+"\s*/g, '');
        newTag = newTag.replace(/\bicon=\{[\s\S]*?\}(?=\s+\w+=|\s*$)/g, '');
        newTag = newTag.replace(/\bdisabled=\{[\s\S]*?\}(?=\s+\w+=|\s*$)/g, '');
        
        if (disabledExpr) {
            return `<View style={{ opacity: ${disabledExpr} ? 0.5 : 1, pointerEvents: ${disabledExpr} ? 'none' : 'auto' as any }}>\n<GameButton${newTag}/>\n</View>`;
        }
        return `<GameButton${newTag}/>`;
    };

    content = content.replace(/<GameButton([^>]*?)\/>/g, replacer);

    fs.writeFileSync(filepath, content, 'utf-8');
};

processFile('f:/Projects/BusinessEmpire/src/screens/CrimeScreen.tsx');
console.log("Done CrimeScreen 2");
