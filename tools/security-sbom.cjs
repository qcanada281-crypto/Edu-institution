// Local snapshot only. Do not include registry URLs or machine-specific paths.
const fs = require('node:fs');
const packages = JSON.parse(fs.readFileSync('node_modules/.package-lock.json', 'utf8')).packages;
const components = new Map();
function add(name, version, scope, integrity) {
    const purl = 'pkg:npm/' + name.replace('@', '%40') + '@' + version;
    const entry = {type:'library', name, version, scope, purl, 'bom-ref':purl};
    if (integrity?.startsWith('sha512-')) {
        entry.hashes = [{alg:'SHA-512', content:Buffer.from(integrity.slice(7), 'base64').toString('hex')}];
    }
    components.set(purl,entry);
}
for (const [dir, pkg] of Object.entries(packages)) {
    if (dir && pkg.version) add(pkg.name || dir.split('node_modules/').pop(),pkg.version,'excluded',pkg.integrity);
}
const pages = fs.readdirSync('.').filter(f=>f.endsWith('.html')).map(f=>fs.readFileSync(f,'utf8')).join('\n');
for (const [,lib,version] of pages.matchAll(/https:\/\/cdnjs\.cloudflare\.com\/ajax\/libs\/([\w.-]+)\/([\d.]+)\//g)) {
    const id = 'cdnjs:' + lib + '@' + version;
    components.set(id, {type:'library', name:lib, version, scope:'required', 'bom-ref':id});
}
const bom = {bomFormat:'CycloneDX', specVersion:'1.5', version:1, components:[...components.values()].sort((a,b)=>a['bom-ref'].localeCompare(b['bom-ref'],'en'))};
fs.writeFileSync('docs/security/sbom.cdx.json', JSON.stringify(bom,null,2)+'\n');
console.log(bom.components.length, 'components');
