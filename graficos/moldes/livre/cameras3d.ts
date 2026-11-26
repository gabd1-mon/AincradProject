// Câmeras do 3D Explicativo (dados puros): usadas pela peça no Remotion e pelo render no Blender.
// posição e alvo em coordenadas do animal: [frente, lado, altura] (lado + = lado de quem assiste)
export type Ponto = [number, number, number];
/** Onde está a parte do corpo que a câmera de close mira (o Animal preenche p a cada quadro, antes da câmera). */
export type Mira = { parte: string; p?: Ponto; r?: number };
export const CAMERAS: Record<string, { de: Ponto; ate: Ponto; alvo: Ponto; alvoAte?: Ponto; semAnimal?: boolean; mundo?: boolean; ceu?: boolean; meioAgua?: boolean; parte?: string; perto?: [Ponto, Ponto]; longe?: number }> = {
  lateral_seguindo: { de: [-2, 7, 2.2], ate: [1.2, 6.4, 2.0], alvo: [0.3, 0, 1.4] },
  // de baixo, mas acima do chão mesmo depois do afastamento de 35% (abaixo de ~0,8 a câmera entrava no chão)
  frente_baixa: { de: [5.2, 1.6, 0.85], ate: [4.2, -1.2, 0.95], alvo: [0, 0, 2.1], alvoAte: [0.3, 0, 2.3] },
  atras: { de: [-5.5, 1.4, 2.3], ate: [-4.3, -1.0, 2.7], alvo: [1.2, 0, 1.6] },
  close_cabeca: { de: [3.3, 2.1, 2.6], ate: [2.6, 1.1, 2.3], alvo: [1.4, 0, 2.1], parte: "cabeca", perto: [[1, 0.9, 0.15], [0.8, 0.75, 0.1]] },
  // chifres: de frente e um pouco acima da cabeça; cupim/costas: de cima e do lado, mirando o lombo
  close_chifres: { de: [3.0, 1.8, 3.6], ate: [2.4, 1.0, 3.3], alvo: [1.4, 0, 2.6], parte: "chifres", perto: [[1, 0.9, 0.5], [0.8, 0.6, 0.35]] },
  close_costas: { de: [-0.8, 3.4, 3.9], ate: [0.6, 2.8, 3.6], alvo: [0.4, 0, 2.2], parte: "costas", perto: [[-0.5, 1, 0.45], [0.2, 1, 0.4]], longe: 1.7 },
  close_cascos: { de: [1.8, 2.3, 0.22], ate: [-0.6, 2.0, 0.28], alvo: [0.5, 0, 0.35], alvoAte: [-0.4, 0, 0.35], parte: "cascos", perto: [[0.6, 1, 0.1], [-0.3, 1, 0.12]] },
  // mãos (macaco usando ferramenta): de frente e de lado, na altura das mãos
  close_maos: { de: [2.6, 2.0, 0.9], ate: [2.0, 1.3, 0.8], alvo: [1.2, 0, 0.6], parte: "maos", perto: [[0.9, 0.9, 0.3], [0.7, 0.6, 0.25]] },
  close_orelhas: { de: [-2.3, 1.3, 3.5], ate: [-1.6, -1.1, 3.3], alvo: [1.7, 0, 2.5], parte: "orelhas", perto: [[-0.5, 1, 0.55], [-0.7, 0.4, 0.5]] },
  // aérea: mira o meio do caminho entre o animal e a poça (os dois e a trilha cabem no quadro)
  // começa no animal e se afasta subindo até mostrar o lugar inteiro (ex.: a seca do sertão)
  afasta: { de: [3.0, 2.0, 2.4], ate: [-11, 11, 9], alvo: [1.2, 0, 1.8], alvoAte: [0, 0, 0.6] },
  aerea: { de: [-6, 8, 11], ate: [-3, 6.5, 9.5], alvo: [0, 0, 0.5], meioAgua: true },
  disparada: { de: [-1.2, 4.2, 1.2], ate: [1.6, 3.6, 1.0], alvo: [1.2, 0, 1.3] },
  orbita: { de: [-6, 6, 2.6], ate: [6, 6, 2.2], alvo: [0.3, 0, 1.5] },
  // briga: de lado e longe, os dois animais cabeça com cabeça no meio
  briga: { de: [1.4, 7.2, 2.2], ate: [3.2, 6.4, 1.9], alvo: [2.3, 0, 1.3] },
  // briga de perto: as duas cabeças se batendo, de lado e na altura delas
  briga_frente: { de: [1.6, 3.6, 1.7], ate: [2.9, 2.8, 1.5], alvo: [2.3, 0, 1.7] },
  // dupla: os dois personagens lado a lado (companheiro), de frente e um pouco de lado, longe o bastante para caber os dois
  dupla: { de: [8.2, 3.2, 2.4], ate: [7.6, 1.2, 2.2], alvo: [0, 0, 1.4] },
  // a 2ª cena seguida dos dois: do outro lado e mais alto
  dupla_alto: { de: [8.4, -2.8, 5.0], ate: [7.6, -0.8, 4.2], alvo: [0, 0, 1.2] },
  // sem o animal: chão rachado com a poça, e o céu (sol e lua)
  chao_sem_animal: { de: [-9, 6, 2.0], ate: [-7, 4.5, 1.6], alvo: [0, 0, 0.2], semAnimal: true, mundo: true },
  // céu: posição e alvo no mundo (olhando para o sol, com os morros embaixo)
  ceu_sol_lua: { de: [0, 12, 1.5], ate: [4, 12, 1.9], alvo: [-14, -60, 9], alvoAte: [-6, -60, 11], semAnimal: true, ceu: true },
};
