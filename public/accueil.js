import { choixLangue, langueAppareil, traducteur, traduirePage } from './langues.js';

traduirePage(traducteur(langueAppareil()));
choixLangue((l) => traduirePage(traducteur(l)));
