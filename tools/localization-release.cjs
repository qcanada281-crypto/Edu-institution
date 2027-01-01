// Build just the language release. No database, credentials, uploads or demo scripts.
const fs = require('node:fs');
const {execFileSync} = require('node:child_process');
const safeEnv = { ...process.env, PATH: process.platform === 'win32' ? 'C:\\Windows\\System32' : '/usr/local/bin:/usr/bin:/bin' };
const production = require('./production-client.cjs');
const files = [
    'js/messages.js', 'js/i18n.js', 'css/i18n.css', 'backend/i18n.php',
    ...'admin-login admin-page faculty-directory inner-pages mobile-public school-footer teacher-profile'.split(' ').map(n=>'css/'+n+'.css'),
    ...'admin-courses admin-gallery admin-notices admin blog gallery lessons portal school-app script teacher teachers'.split(' ').map(n=>'js/'+n+'.js'),
    'sw.js',
    ...'admin contact courses gallery index inscription lessons login programs reset_password reset_password_form teacher teachers'.split(' ').map(n=>n+'.html'),
    'les notes.html'
];
const release = {};
for (const file of files) {
    let data = production(file,fs.readFileSync(file,'utf8'));
    if (file.endsWith('.html')) {
        data = data.replace(/(src|href)="((?:js|css)\/[\w-]+\.(?:js|css))(?:\?[^"]*)?"/g,
            (raw,attr,url)=>files.includes(url)?attr+'="'+url+'?v=20270101arfr"':raw);
        if (!data.includes('js/i18n.js')) throw Error(file);
    }
    if (/login_diagnostic\.php|(?:Admin|Secretary)@2026|(?:site|admin)-demo\.js/.test(data)) throw Error(file);
    if(file.endsWith('.js') && !new (require('node:vm').Script)(data,{filename:file})) throw Error(file);
    if(file.endsWith('.php')) execFileSync('D:/xammpp/php/php.exe',['-l'],{input:data, env:safeEnv});
    release[file] = data;
}
if(process.argv.includes('--json'))process.stdout.write(JSON.stringify(release));
else console.log(files.length+' production files verified');
