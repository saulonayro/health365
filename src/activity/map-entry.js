import L from 'leaflet';
import { createActivityMap } from './map.js';

window.Health365ActivityMap=Object.freeze({create:(container,options={})=>createActivityMap({L,container,...options})});
