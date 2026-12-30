import {defineConfig} from 'vite'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'
import {readFileSync} from 'node:fs'
import {randomUUID} from 'node:crypto'
import {version} from './package.json'
const builtAt=new Date().toISOString(),buildId=Date.now()+'-'+randomUUID().slice(0,8)
export default defineConfig({
 base:'./',
 define:{__APP_VERSION__:JSON.stringify(version),__BUILD_ID__:JSON.stringify(buildId),__BUILD_TIME__:JSON.stringify(builtAt)},
 plugins:[react(),tailwind(),{name:'写入版本与离线资源',enforce:'post',generateBundle(_,bundle){
 const files=['./','./index.html','./morning.svg','./icon.svg','./icon-192.png','./icon-512.png','./apple-touch-icon.png','./manifest.json',...Object.keys(bundle).filter(k=>k.startsWith('assets/')).map(k=>'./'+k)]
 this.emitFile({type:'asset',fileName:'version.json',source:JSON.stringify({version,builtAt,buildId})})
 this.emitFile({type:'asset',fileName:'sw.js',source:readFileSync('src/pwa/sw.js','utf8').replace('BUILD_ID',buildId).replace('/*FILES*/',JSON.stringify(files))})
 }}]
})
