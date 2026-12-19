import {area,entry,field,requireValue,t} from '../shared.js';
import {csv} from '../text-data/index.js';
import {htmlToText,markdownToEpub,markdownToHtml,markdownToText} from './documents.js';

function exportText(text, filename, type, label) {
  return {text,blob:new Blob([text],{type}),filename,downloadLabel:'Download '+label};
}
const convert = (name, description, label, filename, type, output, transform) =>
  entry(name+' Converter',description,[area('text',label)],async ({text})=>exportText(await transform(text),filename,type,output));

export const documentConverters = [
  entry('Markdown to EPUB Converter','Turn a Markdown document into a downloadable ebook.',[
    field('file','Markdown file','file',{optional:true,accept:'.md,.markdown,.txt'}),
    field('text','Or paste Markdown','textarea',{optional:true}),
    t('title','Book title',{optional:true}),t('author','Author',{optional:true}),
    t('language','Language code',{value:'en'}),
    field('cover','Cover image (optional)','file',{optional:true,accept:'image/png,image/jpeg,.png,.jpg,.jpeg'})
  ],markdownToEpub,'An uploaded file takes priority. Headings become contents links. Upload a PNG or JPEG up to 10 MB for the cover. Images in the Markdown body use their alt text.'),
  convert('Markdown to HTML','Export Markdown as a standalone HTML document.','Markdown','document.html','text/html','HTML',
    async text=>'<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><title>Converted Markdown</title></head><body>'+await markdownToHtml(text)+'</body></html>'),
  convert('Markdown to Plain Text','Extract readable text from Markdown.','Markdown','document.txt','text/plain','text',markdownToText),
  convert('HTML to Plain Text','Extract text from HTML and skip scripts and styles.','HTML','document.txt','text/plain','text',htmlToText),
  convert('Plain Text to Markdown','Escape Markdown punctuation so plain text displays literally.','Plain text','document.md','text/markdown','Markdown',
    text=>text.replace(/[!"#$%&'()*+,\-./:;<=>?@[\]\\^_\x60{|}~]/g,'\\$&'))
];

function delimit(text, from, to) {
  return csv(text.replace(/^\uFEFF/,''),from).map(row=>row.map(value=>
    value === '' || value.includes(to) || /["\r\n]/.test(value) ? '"'+value.replaceAll('"','""')+'"' : value
  ).join(to)).join('\r\n');
}

export const fileDataConverters = [
  convert('CSV to TSV','Convert comma-separated records to tab-separated records.','CSV data','records.tsv','text/tab-separated-values','TSV',text=>delimit(text,',','\t')),
  convert('TSV to CSV','Convert tab-separated records to comma-separated records.','TSV data','records.csv','text/csv','CSV',text=>delimit(text,'\t',',')),
  convert('JSON to NDJSON','Write each item in a JSON array on its own line.','JSON array','records.ndjson','application/x-ndjson','NDJSON',text=>{
    const values=JSON.parse(text);
    requireValue(Array.isArray(values) && values.length,'Enter a nonempty JSON array.');
    return values.map(value=>JSON.stringify(value)).join('\n')+'\n';
  }),
  convert('NDJSON to JSON','Combine newline-delimited JSON records into an array.','NDJSON data','records.json','application/json','JSON',text=>{
    const values=text.replace(/^\uFEFF/,'').split(/\r\n|\n|\r/).flatMap((line,index)=>{
      if (!line.trim()) return [];
      try { return [JSON.parse(line)]; } catch { throw new Error('Invalid JSON on line '+(index+1)+'.'); }
    });
    requireValue(values.length,'Enter at least one JSON record.');
    return JSON.stringify(values,null,2);
  })
];
