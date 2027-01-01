// Run with Node from the project root. Only htdocs/ is public.
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const {execFileSync: run} = require('node:child_process');
const safeEnv = { ...process.env, PATH: process.platform === 'win32' ? 'C:\\Windows\\System32' : '/usr/local/bin:/usr/bin:/bin' };
const {randomBytes} = require('node:crypto');
const verifyOnly = process.argv.includes('--verify-only');
const root = verifyOnly ? '' : fs.mkdtempSync(path.join(os.tmpdir(), 'Kawkab-'));
const web = path.join(root, 'htdocs');
const php = 'D:/xammpp/php/php.exe';
const write = (file, data) => {
    if (!verifyOnly) return fs.writeFileSync(path.join(web, file), data);
    if (file.endsWith('.php')) {
        run(process.platform === 'win32' ? php : 'php', ['-l'], {input:data, stdio:['pipe','ignore','pipe'], env:safeEnv});
    }
};
const read = file => fs.readFileSync(file, 'utf8');
if (!verifyOnly) {
    for (const dir of ['backend','js','uploads']) fs.mkdirSync(path.join(web,dir),{recursive:true});
    for (const dir of ['css','images']) fs.cpSync(dir,path.join(web,dir),{recursive:true});
    fs.copyFileSync('sw.js',path.join(web,'sw.js'));
    fs.copyFileSync('uploads/.htaccess',path.join(web,'uploads/.htaccess'));
}
write('.htaccess', '<IfModule mod_headers.c>\nHeader always set X-Content-Type-Options "nosniff"\nHeader always set Referrer-Policy "strict-origin-when-cross-origin"\nHeader always set Content-Security-Policy "frame-ancestors \'self\'; base-uri \'self\'"\n</IfModule>\nRewriteEngine On\nRewriteCond %{HTTPS} !=on\nRewriteRule ^ https://kawkab-alouloum.site.je%{REQUEST_URI} [R=302,L]\n');
write('backend/.htaccess','<FilesMatch "^(config|database)\\.php$">\nOrder allow,deny\nDeny from all\n</FilesMatch>\n');
write('backend/database.php', "<?php\n// Replace only the placeholder inside the quotes on the hosting account.\nreturn 'MYSQL_PASSWORD_HERE';\n");
const endpoints = new Set(['config','i18n','portal_access','notice_store','notice_push']);
for (const file of [...fs.readdirSync('.').filter(f=>f.endsWith('.html')),
    ...fs.readdirSync('js').filter(f=>f.endsWith('.js')&&!f.endsWith('-demo.js')).map(f=>'js/'+f)]) {
    const s = require('./production-client.cjs')(file, read(file));
    for(const m of s.matchAll(/backend\/([a-z_]+)\.php/g)) endpoints.add(m[1]);
    write(file,s);
}
for(const name of endpoints){
    const file='backend/'+name+'.php';
    let s=read(file);
    if(name==='config') s=s.replace(/const DB_HOST[\s\S]*?const DB_CHARSET/,[
        "ini_set('display_errors','0');",
        "const DB_HOST = 'sql212.infinityfree.com:3306';",
        "const DB_NAME = 'if0_43810714_school';",
        "const DB_USER = 'if0_43810714';",
        "define('DB_PASS', require __DIR__ . '/database.php');",
        'const DB_CHARSET'].join('\n'))
        .replace(/getenv\('DB_\w+'\) \?: /g,'')
        .replace(/\/\/ Add fallback ports[\s\S]*?\$lastException = null;/,'$lastException = null;')
        .split('\n').filter(line => { const t = line.trim(); return t !== "'code' => 'Admin@2026'," && t !== "'code' => 'Secretary@2026',"; }).join('\n')
        .replace('الرجاء التحقق من إعدادات XAMPP.', 'يرجى التواصل مع الإدارة.');
    if(name==='admin_auth') s=s.replace(/\/\/ Only seed missing local accounts[\s\S]*?\$admin = db_query/,'$admin = db_query')
        .split('\n').filter(line => !line.trimStart().startsWith('$roleCode = ') && !line.trimStart().startsWith('$roleName = ')).join('\n');
    if(name==='db_health') s=s.replace(/ensure_messages_table\(\);[\s\S]*?\];/,
        "$databaseName = DB_NAME;\n$requiredTables = ['admins','students','registration_requests','grades','attendance','teachers','messages'];");
    if(/defaultRoleHash|(?:Admin|Secretary)@2026|127\.0\.0\.1:3306/.test(s)) throw Error(file);
    write(file,s);
}
if (verifyOnly) {
    console.log('Transformed PHP modules checked:', endpoints.size);
    process.exit(0);
}
const tables='admins announcements attendance grades lessons messages registration_requests school_courses students teachers teacher_absences teacher_homework teacher_requests teacher_timetable'.split(' ');
let sql=run('D:/xammpp/mysql/bin/mysqldump.exe',['-h','127.0.0.1','-u','root','--no-data','--skip-triggers','--skip-add-drop-table','--skip-lock-tables','--skip-comments','portfolio_db',...tables],{encoding:'utf8', env:safeEnv})
    .replace(/ AUTO_INCREMENT=\d+/g,'');
if(/INSERT INTO|DROP TABLE|CREATE DATABASE|^USE /im.test(sql) || sql.split('CREATE TABLE ').length!==tables.length+1) throw Error('Unexpected schema');
let accounts='';
for(const [role,user] of [['Director','admin'],['Secretary','secretary']]){
    const email=user+'@kawkab-ouloum.ma', code=randomBytes(16).toString('hex');
    const hash=run(php,['-r','echo password_hash(stream_get_contents(STDIN), PASSWORD_DEFAULT);'],{input:code,encoding:'utf8', env:safeEnv});
    sql+="\nINSERT INTO admins (full_name,email,code,status) VALUES ('"+role+"','"+email+"','"+hash+"','active');\n";
    accounts+=role+' '+email+' '+code+'\n';
}
fs.writeFileSync(path.join(root,'school.sql'),sql);
fs.writeFileSync(path.join(root,'PRIVATE-logins.txt'),accounts);
for(const file of fs.readdirSync(web,{recursive:true})){
    const full=path.join(web,file);
    if(file.endsWith('.php')) run(php,['-l',full],{env:safeEnv});
    if(file.endsWith('.js')) run(process.execPath,['--check',full],{env:safeEnv});
}
console.log(root);
console.log([...endpoints].sort((a,b)=>a.localeCompare(b)).join(' '));
