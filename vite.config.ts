import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';

export default defineConfig({
  plugins: [react(),{
    name:'local-original-artwork',
    configureServer(server){server.middlewares.use((request,response,next)=>{
      const match=request.url?.match(/^\/api\/artwork\/(\d+)(?:\?|$)/);if(!match)return next();
      const candidates=[path.resolve('.local/artwork-cache',match[1]+'.jpeg'),path.resolve('../assets/nft-reference/full',match[1]+'.jpeg')];
      const file=candidates.find(p=>fs.existsSync(p));if(!file)return next();response.setHeader('Content-Type','image/jpeg');response.setHeader('Cache-Control','public,max-age=300');fs.createReadStream(file).pipe(response);
    });}
  },{
    name:'publish-static-shell',
    writeBundle(){
      fs.cpSync('public/data','dist/data',{recursive:true});
      fs.copyFileSync('public/favicon.svg','dist/favicon.svg');fs.cpSync('public/licenses','dist/licenses',{recursive:true});
      if(fs.existsSync('public/schematics')){fs.mkdirSync('dist/schematics',{recursive:true});for(const name of fs.readdirSync('public/schematics'))if(name.endsWith('.webp'))fs.copyFileSync('public/schematics/'+name,'dist/schematics/'+name);}
    }
  }],
  server: { port: 5174, watch:{ignored:['**/.local/**','**/review/**','**/public/media/**','**/dist/**']}, proxy: { '/api/ownership': 'http://127.0.0.1:8807', '/api/artwork':'http://127.0.0.1:8807', '/api/health':'http://127.0.0.1:8807' } },
  build: {
    copyPublicDir: false,
    target: 'es2022',
    rollupOptions: { output: { manualChunks(id) {if(id.includes('/node_modules/three/'))return 'three';if(/\/node_modules\/(react|react-dom|scheduler)\//.test(id))return 'react';} } }
  }
});
