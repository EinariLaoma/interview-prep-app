declare module 'mammoth/mammoth.browser' {
 const reader:{extractRawText(input:{arrayBuffer:ArrayBuffer}):Promise<{value:string}>}
 export default reader
}
declare module 'pdfjs-dist/legacy/build/pdf.mjs' {
 export * from 'pdfjs-dist'
}
