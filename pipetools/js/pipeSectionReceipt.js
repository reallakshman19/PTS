import {circularSection} from '../../src/engine/props/sectionProps.js';
import {unwrapProperty} from './engineeringProperty.js';

// Nominal geometric properties only; no corrosion, tolerance, or code allowance.
export function nominalPipeSection(od,wall){
 const numbers=[od,wall].map(v=>unwrapProperty(v));
 return circularSection({od:numbers[0],wall:numbers[1]});
}
export function catalogNominalSection(row){
 if(String(row.componentType??row.component??'').toUpperCase()!=='PIPE')return null;
 return nominalPipeSection(row.odMm??row.dimensions?.odMm,row.wallMm??row.thicknessMm??row.dimensions?.wallMm??row.dimensions?.thicknessMm);
}
export const nominalSectionFormula='I = π/64 × (OD⁴ − ID⁴); ID = OD − 2t';
export function nominalSectionValues(section,imperial=false){
 const f=imperial?25.4:1,u=imperial?'in':'mm';
 return [
  ['OD',section.od/f,u],['Wall',section.nominalWall/f,u],['ID',section.id/f,u],
  ['Area A',section.area/f**2,u+'²'],['Bending I',section.inertia/f**4,u+'⁴'],
  ['Section modulus Z',section.sectionModulus/f**3,u+'³']
 ];
}
export function sectionNumber(number){return Number(number.toPrecision(10)).toString();}
