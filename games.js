export const GAMES=[
 {
  id:'opera',title:'The Opera Game',year:1858,white:'Paul Morphy',black:'Duke of Brunswick & Count Isouard',place:'Paris',opening:'Philidor Defence',
  description:'Every white piece joins the attack. Morphy sacrifices his queen to finish with a rook and bishop.',
  moves:'e4 e5 Nf3 d6 d4 Bg4 dxe5 Bxf3 Qxf3 dxe5 Bc4 Nf6 Qb3 Qe7 Nc3 c6 Bg5 b5 Nxb5 cxb5 Bxb5+ Nbd7 O-O-O Rd8 Rxd7 Rxd7 Rd1 Qe6 Bxd7+ Nxd7 Qb8+ Nxb8 Rd8#',
  notes:{
   5:'Black pins the knight, but the bishop will soon be exchanged.',
   18:'Morphy sacrifices a knight to open the queenside.',
   23:'Queenside castling brings the rook straight onto the open d-file.',
   24:'The rook sacrifice removes the defender of d7.',
   30:'Queen sacrifice. The knight is forced to abandon its defense of the back rank.',
   32:'Checkmate. The bishop on g5 seals e7 while the rook takes d8.'
  }
 },
 {
  id:'immortal',title:'The Immortal Game',year:1851,white:'Adolf Anderssen',black:'Lionel Kieseritzky',place:'London',opening:"King's Gambit",
  description:'Anderssen gives up a bishop, both rooks, and his queen, then mates with three minor pieces.',
  moves:'e4 e5 f4 exf4 Bc4 Qh4+ Kf1 b5 Bxb5 Nf6 Nf3 Qh6 d3 Nh5 Nh4 Qg5 Nf5 c6 g4 Nf6 Rg1 cxb5 h4 Qg6 h5 Qg5 Qf3 Ng8 Bxf4 Qf6 Nc3 Bc5 Nd5 Qxb2 Bd6 Bxg1 e5 Qxa1+ Ke2 Na6 Nxg7+ Kd8 Qf6+ Nxf6 Be7#',
  notes:{
   2:'White offers the f-pawn to draw Black’s central pawn away.',
   18:'The knight on f5 attacks g7 and becomes the center of the attack.',
   33:'Anderssen leaves both rooks exposed and develops another attacking piece.',
   36:'A pawn advances with tempo, cutting the black queen off from f6.',
   40:'The white knight takes g7 with check.',
   42:'The queen is sacrificed to pull the knight away from its defensive square.',
   44:'Checkmate by the bishop on e7.'
  }
 },
 {
  id:'evergreen',title:'The Evergreen Game',year:1852,white:'Adolf Anderssen',black:'Jean Dufresne',place:'Berlin',opening:'Evans Gambit',
  description:'A rook and a queen are sacrificed. The two bishops then weave the final mating net.',
  moves:'e4 e5 Nf3 Nc6 Bc4 Bc5 b4 Bxb4 c3 Ba5 d4 exd4 O-O d3 Qb3 Qf6 e5 Qg6 Re1 Nge7 Ba3 b5 Qxb5 Rb8 Qa4 Bb6 Nbd2 Bb7 Ne4 Qf5 Bxd3 Qh5 Nf6+ gxf6 exf6 Rg8 Rad1 Qxf3 Rxe7+ Nxe7 Qxd7+ Kxd7 Bf5+ Ke8 Bd7+ Kf8 Bxe7#',
  notes:{
   6:'The Evans Gambit offers a pawn for rapid development.',
   20:'The bishop on a3 pins the knight on e7 against the king.',
   32:'White sacrifices a knight to open lines toward the black king.',
   36:'The quiet rook move prepares a decisive combination.',
   38:'White sacrifices the rook on e7.',
   40:'Another queen sacrifice draws the black king into the open.',
   42:'Double check from the bishop and the rook.',
   46:'Checkmate. Both bishops close the net around the black king.'
  }
 }
];
for(const g of GAMES)g.list=g.moves.split(/\s+/);
