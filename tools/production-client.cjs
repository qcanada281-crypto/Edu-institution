// Keep full releases and incremental FTPS uploads on the same production settings.
function productionClient(file, source) {
    let s = source.replace(/<script[^>]+src="js\/(?:admin|site)-demo\.js[^"]*"><\/script>/g,'');
    if (file==='admin.html') s=s.replace(/(<div id="adminLoginFeedback"[^>]*><\/div>)[\s\S]*?<\/section>/,'$1\n</section>');
    s=s.replace(/(?:Admin|Secretary)@2026/g,'••••••••').replace(/تأكد من تشغيل XAMPP\/MySQL أو افتح backend\/login_diagnostic\.php\./g,'حاول مرة أخرى لاحقاً.');
    if(file==='about.html') s='<meta charset="utf-8"><meta http-equiv="refresh" content="0;url=index.html"><a href="index.html">كوكب العلوم</a>';
    if (file === 'admin.html' && /demoLoginDirector|demoLoginSecretary|test-fill-actions/.test(s)) {
        throw Error('Unexpected login template. Check the production version before publishing.');
    }
    if (/(?:admin|site)-demo\.js/.test(s)) throw Error('Demo script detected');
    return s;
}
module.exports = productionClient;

if (require.main === module) {
    const file = process.argv[2];
    if (!['admin.html','js/admin.js'].includes(file)) throw Error('Unsupported file');
    const source = require('node:fs').readFileSync(require('node:path').join(__dirname,'..',file),'utf8');
    process.stdout.write(Buffer.from(productionClient(file, source)).toString('base64'));
}
