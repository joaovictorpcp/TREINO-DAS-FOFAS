// One stable, high-contrast palette for all 26 block letters across the app.
export const BLOCK_COLORS=Object.freeze(Object.fromEntries([...('ABCDEFGHIJKLMNOPQRSTUVWXYZ')].map((letter,i)=>[letter,[
 '#CCFF00','#00B0FF','#FFC400','#FF5733','#E040FB','#00E5FF','#FF80AB','#A78BFA','#34D399','#FBBF24','#FCA5A5','#60A5FA','#F472B6','#2DD4BF','#FB923C','#C4B5FD','#A3E635','#38BDF8','#FDE047','#F87171','#E879F9','#67E8F9','#FDA4AF','#818CF8','#86EFAC','#FDBA74'
][i]])));
export function getBlockColor(value){const letter=String(value??'').trim().toUpperCase().match(/^[A-Z]/)?.[0];return letter?BLOCK_COLORS[letter]:null;}
