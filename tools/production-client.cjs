// Keep full releases and incremental FTPS uploads on the same production settings.
function productionClient(file, source) {
    let s = source.replace(/<script[^>]+src="js\/(?:admin|site)-demo\.js[^"]*"><\/script>/g,'');
    if (file==='admin.html') s=s.replace(/(<div id="adminLoginFeedback"[^>]*><\/div>)[\s\S]*?<\/section>/,'$1\n</section>');
    s=s.replace(/(?:Admin|Secretary)@2026/g,'••••••••').replace(/تأكد من تشغيل XAMPP\/MySQL أو افتح backend\/login_diagnostic\.php\./g,'حاول مرة أخرى لاحقاً.');
    if (file==='js/messages.js') {
        s=s.replace('Vérifiez XAMPP/MySQL ou ouvrez backend/login_diagnostic.php.', 'Réessayez plus tard.')
            .replace('الرجاء التحقق من إعدادات XAMPP.', 'يرجى التواصل مع الإدارة.')
            .replace('Vérifiez les paramètres XAMPP.', 'Contactez l’administration.');
    }
    if(file==='about.html') s='<meta charset="utf-8"><meta http-equiv="refresh" content="0;url=index.html"><a href="index.html">Kawkab Al Ouloum</a>';
    if (file === 'admin.html' && /demoLoginDirector|demoLoginSecretary|test-fill-actions/.test(s)) {
        throw Error('Unexpected login template. Check the production version before publishing.');
    }
    if (/(?:admin|site)-demo\.js/.test(s)) throw Error('Demo script detected');
    return s;
}
module.exports = productionClient;

if (require.main === module) {
    const file = process.argv[2];
    if (!['admin.html','js/admin.js','js/messages.js'].includes(file)) throw Error('Unsupported file');
    const source = require('node:fs').readFileSync(require('node:path').join(__dirname,'..',file),'utf8');
    process.stdout.write(Buffer.from(productionClient(file, source)).toString('base64'));
}
