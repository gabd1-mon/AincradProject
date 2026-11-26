// style.js — os 3 "acabamentos" de época do molde ELEMENTAR 1930. Tudo é desenhado em COR;
// o acabamento é aplicado no pós (film.js → grade()):
//   pb    = P&B 1930 (Fleischer, igual ao vídeo da EPCAR)
//   tech  = Technicolor 1937 (cor de desenho clássico, desbotada e quente)
//   cartaz= Cartaz de Guerra 1944 (cores chapadas de pôster + retícula, papel)
const Q = new URLSearchParams(location.search);
export const STYLE = Q.get('style') || 'pb';

// paleta de cores do mundo (usada pelos fundos e personagens)
export const C = {
  skin: '#F6D9BC', skinSh: '#E2B48F',
  olive: '#6E7446', oliveD: '#4B5030', oliveL: '#8F9461', khaki: '#B8A77A',
  helmet: '#5E6440', helmetD: '#40452A',
  boot: '#3A2A1E', wood: '#7A5534', woodD: '#55391F',
  snow: '#F4F2EC', snowSh: '#C9D2DB', sky0: '#9FB4C4', sky1: '#D9DEDC', skyNight: '#2C3448',
  stone: '#A79F8E', stoneD: '#7C7465', roof: '#9A5A3C',
  mount: '#8D97A0', mountD: '#6E7880', mountFar: '#B5BEC6',
  red: '#B5352A', yellow: '#E8B92E', green: '#2F8A3A', blue: '#2C4C8C',
  ink: '#0E0D0C', paper: '#F1EEE6', white: '#FCFBF7',
};
