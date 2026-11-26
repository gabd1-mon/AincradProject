// Estilos de edição mostrados na aba Moldes (prévia = estilos/<n>.mp4 + <n>.jpg, prontas).
// O molde de um canal guarda o estilo escolhido em "estilo" (= id abaixo). Na produção, o Claude refaz o vídeo
// seguindo o projeto de referência ("ref": pasta com TREATMENT.md / build.sh / index.html daquele estilo).
window.ESTILOS_V = 5;   // suba este número sempre que refizer as prévias
window.ESTILOS = [
 {id:'aurora-glass', n:11, nome:'Aurora glass', desc:'Cartões de vidro fosco sobre manchas de aurora, interface elegante.', ref:'ESTILOS/motores/mg-styles-15/demos/sharingan-aurora-glass'},
 {id:'pixel-rpg', n:3, nome:'Pixel RPG', desc:'Jogo 16-bit: caixas de diálogo, menus, batalha e LEVEL UP.', ref:'ESTILOS/pixel-rpg'},
 {id:'cartoon-1930', n:2, nome:'Cartoon 1930', desc:'Desenho antigo preto e branco, braços de mangueira, big band.', ref:'ESTILOS/cartoon-1930'},
 {id:'ascii-crt', n:12, nome:'Terminal ASCII', desc:'Monitor verde antigo desenhando tudo com letras e caracteres.', ref:'ESTILOS/ascii-crt'},
 {id:'backrooms', n:6, nome:'Backrooms', desc:'Filmagem achada em escritórios amarelos infinitos, clima estranho.', ref:'ESTILOS/backrooms'},
 {id:'caderno-lendas', n:13, nome:'Caderno de Lendas', req:'canvas', desc:'Lenda/curiosidade dark desenhada a lápis num caderno, professor simpático, corte a cada 2-5 s.', ref:'ESTILOS/caderno-lendas'},
 {id:'caderno-lendas-3d', n:15, nome:'Caderno de Lendas 3D', req:'blender', desc:'Lenda/curiosidade em 3D no Blender: bonecos de figurinha com rosto expressivo num mundo realista, câmera viva, corte a cada 2 s.', ref:'ESTILOS/caderno-lendas-3d'},
 {id:'elementar-1930', n:14, nome:'Elementar 1930', desc:'Curso ELEMENTAR: desenho Fleischer P&B 1930, rapaz de óculos, big band, vinheta da logo.', ref:'ESTILOS/elementar-1930'},
];
