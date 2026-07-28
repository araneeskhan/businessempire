const fs = require('fs');

const path = 'src/screens/DashboardScreen.tsx';
let code = fs.readFileSync(path, 'utf8');

// Replace Button usages
code = code.replace(/<Button\s+([^>]*?)variant="primary"([^>]*?)>/g, '<Button color="blue" $1$2>');
code = code.replace(/<Button\s+([^>]*?)variant="danger"([^>]*?)>/g, '<Button color="red" $1$2>');
code = code.replace(/<Button\s+([^>]*?)variant="secondary"([^>]*?)>/g, '<Button color="blue" $1$2>');

// Remove unsupported props from GameButton
code = code.replace(/size="sm"/g, '');
code = code.replace(/accentColor=\{.*?\}/g, '');
code = code.replace(/accentGradient=\{.*?\}/g, '');

fs.writeFileSync(path, code);
console.log('Fixed DashboardScreen.tsx');
