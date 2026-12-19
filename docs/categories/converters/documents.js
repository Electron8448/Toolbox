import {requireValue} from '../shared.js';

const xml = value => String(value).replace(/[^\u0009\u000a\u000d\u0020-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]/gu, '\ufffd')
  .replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'})[char]);
const supported = new Set('p h1 h2 h3 h4 h5 h6 ul ol li blockquote pre code strong em b i del s table thead tbody tr th td a hr br'.split(' '));
const omitted = new Set(['script','style','iframe','object','template','svg','math','textarea']);
const blocks = new Set('p h1 h2 h3 h4 h5 h6 ul ol li blockquote pre table tr div section article header footer'.split(' '));

function fragment(html) {
  const template = document.createElement('template');
  template.innerHTML = html;
  return template.content;
}

async function markdownFragment(text) {
  const {Marked} = await import('../../vendor/marked.mjs');
  const parser = new Marked({renderer: {html: token => xml(token.text)}});
  return fragment(parser.parse(text));
}

function serialize(node, headings) {
  if (node.nodeType === 3) return xml(node.data);
  const tag = node.localName;
  if (omitted.has(tag)) return '';
  if (tag === 'img') return xml(node.getAttribute('alt') || '');
  const content = [...node.childNodes].map(child => serialize(child, headings)).join('');
  if (!supported.has(tag)) return content;
  if (tag === 'br' || tag === 'hr') return '<'+tag+' />';
  let attrs = '';
  if (/^h[1-6]$/.test(tag) && headings) {
    const id = 'heading-'+(headings.length+1);
    headings.push({id,label:node.textContent.trim() || 'Section'});
    attrs = ' id="'+id+'"';
  }
  if (tag === 'a') {
    const href = node.getAttribute('href') || '';
    if (!/^(https?:\/\/|mailto:)/i.test(href)) return content;
    attrs = ' href="'+xml(href)+'"';
  }
  if (tag === 'ol' && /^\d+$/.test(node.getAttribute('start') || '')) attrs = ' start="'+node.getAttribute('start')+'"';
  return '<'+tag+attrs+'>'+content+'</'+tag+'>';
}

function plainText(node) {
  if (node.nodeType === 3) return node.data;
  const tag = node.localName;
  if (omitted.has(tag)) return '';
  if (tag === 'img') return node.getAttribute('alt') || '';
  if (tag === 'br' || tag === 'hr') return '\n';
  const content = [...node.childNodes].map(plainText).join('');
  if (tag === 'td' || tag === 'th') return content+'\t';
  if (blocks.has(tag)) return '\n'+content+'\n';
  return content;
}

export const htmlToText = html => plainText(fragment(html)).replace(/[ \t]+\n/g,'\n').replace(/\n{3,}/g,'\n\n').trim();
export const markdownToText = async text => plainText(await markdownFragment(text)).replace(/[ \t]+\n/g,'\n').replace(/\n{3,}/g,'\n\n').trim();
export const markdownToHtml = async text => serialize(await markdownFragment(text));

async function readCover(file) {
  requireValue(file.size <= 10*1024*1024, 'Choose a cover image up to 10 MB.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  const png = [137,80,78,71,13,10,26,10].every((byte,index)=>bytes[index] === byte);
  const jpeg = bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
  requireValue(png || jpeg, 'Choose a PNG or JPEG cover image.');
  const type = png ? 'image/png' : 'image/jpeg';
  const image = await createImageBitmap(new Blob([bytes],{type})).catch(()=>null);
  requireValue(image, 'The cover image could not be opened. Choose another PNG or JPEG.');
  image.close();
  return {bytes,type,filename:png ? 'cover.png' : 'cover.jpg'};
}

export async function markdownToEpub({file,text,title,author,language,cover}) {
  requireValue(!file || file.size <= 2*1024*1024, 'Choose a Markdown file under 2 MB.');
  const markdown = file ? await file.text() : text;
  requireValue(markdown.trim() && markdown.length <= 2*1024*1024, 'Enter Markdown content under 2 MB.');
  language = (language.trim() || 'en');
  requireValue(/^[a-z]{2,8}(?:-[a-z0-9]{1,8})*$/i.test(language), 'Enter a language code such as en or en-GB.');
  const coverImage = cover ? await readCover(cover) : null;
  const source = await markdownFragment(markdown);
  const bookTitle = title.trim() || source.querySelector('h1')?.textContent.trim() || file?.name.replace(/\.[^.]+$/,'') || 'Untitled book';
  const headings = [];
  const content = serialize(source, headings);
  const identifier = 'urn:uuid:'+crypto.randomUUID();
  const modified = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
  const xhtml = body => '<?xml version="1.0" encoding="UTF-8"?>\n<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="'+xml(language)+'" xml:lang="'+xml(language)+'"><head><title>'+xml(bookTitle)+'</title></head><body>'+body+'</body></html>';
  const toc = headings.length ? headings.map(({id,label})=>'<li><a href="book.xhtml#'+id+'">'+xml(label)+'</a></li>').join('') : '<li><a href="book.xhtml">'+xml(bookTitle)+'</a></li>';
  const {zipSync,strToU8} = await import('../../vendor/fflate.mjs');
  const coverManifest = coverImage
    ? '<item id="cover-image" href="'+coverImage.filename+'" media-type="'+coverImage.type+'" properties="cover-image"/>'
      +'<item id="cover-page" href="cover.xhtml" media-type="application/xhtml+xml"/>'
    : '';
  const mime = 'application/epub+zip';
  const archive = zipSync({
    mimetype: [strToU8(mime), {level:0}],
    'META-INF/container.xml': strToU8('<?xml version="1.0"?><container xmlns="urn:oasis:names:tc:opendocument:xmlns:container" version="1.0"><rootfiles><rootfile full-path="EPUB/package.opf" media-type="application/oebps-package+xml"/></rootfiles></container>'),
    'EPUB/package.opf': strToU8('<?xml version="1.0" encoding="UTF-8"?>'
      +'<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="book-id">'
      +'<metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="book-id">'+identifier+'</dc:identifier>'
      +'<dc:title>'+xml(bookTitle)+'</dc:title><dc:language>'+xml(language)+'</dc:language>'
      +(author.trim() ? '<dc:creator>'+xml(author.trim())+'</dc:creator>' : '')
      +'<meta property="dcterms:modified">'+modified+'</meta></metadata>'
      +'<manifest><item id="book" href="book.xhtml" media-type="application/xhtml+xml"/>'
      +'<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>'+coverManifest+'</manifest>'
      +'<spine>'+(coverImage ? '<itemref idref="cover-page"/>' : '')+'<itemref idref="book"/></spine></package>'),
    'EPUB/nav.xhtml': strToU8(xhtml('<nav epub:type="toc" id="toc"><h1>Contents</h1><ol>'+toc+'</ol></nav>')),
    'EPUB/book.xhtml': strToU8(xhtml(content)),
    ...(coverImage ? {
      ['EPUB/'+coverImage.filename]: [coverImage.bytes,{level:0}],
      'EPUB/cover.xhtml': strToU8(xhtml('<section epub:type="cover" style="text-align:center"><img src="'+coverImage.filename+'" alt="'+xml('Cover of '+bookTitle)+'" style="max-width:100%; height:auto" /></section>'))
    } : {})
  });
  const filename = bookTitle.replace(/[<>:"/\\|?*\x00-\x1f]/g,'-').replace(/^[. ]+|[. ]+$/g,'').slice(0,100) || 'book';
  return {text:'EPUB ready for download.', blob:new Blob([archive], {type:mime}), filename:filename+'.epub', downloadLabel:'Download EPUB'};
}
