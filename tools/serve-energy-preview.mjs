import { startStaticServer } from './serve-static.mjs';
const port=Number(process.env.SOLAR_ENERGY_PORT||8148);
if(!Number.isInteger(port)||port<1024||port>65535)throw Error('SOLAR_ENERGY_PORT phải từ 1024 đến 65535.');
const root=new URL('../',import.meta.url);
const {fileURLToPath}=await import('node:url');
const server=await startStaticServer(fileURLToPath(root),port);
console.log(`ve3d — trình bày hệ điện: http://127.0.0.1:${port}/?present=energy&roof=ton&panels=9&kwp=5.58&pvModel=longi-620`);
console.log('Nhánh thử nghiệm riêng. Ctrl+C để dừng.');
process.on('SIGINT',()=>server.close(()=>process.exit(0)));
