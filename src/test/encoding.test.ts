import { describe, it, expect } from 'vitest';
import { decodeTextBuffer, hasBrokenEncoding } from '../components/finance/StatementUpload';

describe('Encoding Detection and Decoding', () => {
  it('should correctly decode a clean UTF-8 string', () => {
    const text = 'Transferência recebida: João e Maria à beira-mar.';
    const buffer = new TextEncoder().encode(text);
    const decoded = decodeTextBuffer(buffer.buffer as ArrayBuffer);
    expect(decoded).toBe(text);
    expect(hasBrokenEncoding(decoded)).toBe(false);
  });

  it('should correctly decode a Latin-1 (ISO-8859-1) file with Portuguese accents', () => {
    // "Lançamento de cartão de crédito: João" in ISO-8859-1
    // ç = E7, ã = E3, á = E1, õ = F5
    const latin1Bytes = new Uint8Array([
      0x4C, 0x61, 0x6E, 0xE7, 0x61, 0x6D, 0x65, 0x6E, 0x74, 0x6F, 0x20, // Lançamento 
      0x64, 0x65, 0x20, // de 
      0x63, 0x61, 0x72, 0x74, 0xE3, 0x6F, 0x20, // cartão 
      0x64, 0x65, 0x20, // de 
      0x63, 0x72, 0xE9, 0x64, 0x69, 0x74, 0x6F, 0x3A, 0x20, // crédito:
      0x4A, 0x6F, 0xE3, 0x6F // João
    ]);
    
    const decoded = decodeTextBuffer(latin1Bytes.buffer as ArrayBuffer);
    expect(decoded).toBe('Lançamento de cartão de crédito: João');
    expect(hasBrokenEncoding(decoded)).toBe(false);
  });

  it('should reject a genuinely corrupted/unsupported file', () => {
    // Random binary data that won't make sense in any text encoding
    const randomBytes = new Uint8Array(100);
    for (let i = 0; i < 100; i++) {
      randomBytes[i] = Math.floor(Math.random() * 256);
    }
    
    // We expect it to either throw because of fatal UTF-8 or fail the printable character heuristic
    expect(() => decodeTextBuffer(randomBytes.buffer as ArrayBuffer)).toThrow(/Falha na detecção de codificação/);
  });

  it('should detect mojibake patterns specifically', () => {
    // Corrupted UTF-8 (Latin-1 read as UTF-8)
    // "João" -> J o ã o (Latin-1) -> J o \xE3 o
    // \xE3 in UTF-8 is start of a sequence, but alone it might become J o  o
    // If it was "ã" -> \xC3\xA3 in UTF-8, but corrupt read as Latin-1 then re-encoded?
    // Let's test the specific patterns we added to the regex
    const mojibake1 = 'JÃ£o'; // Common corruption for João
    expect(hasBrokenEncoding(mojibake1)).toBe(true);
    
    const mojibake2 = 'CrÃ©dito'; // Common corruption for Crédito
    expect(hasBrokenEncoding(mojibake2)).toBe(true);
  });

  it('should NOT flag legitimate "Â" or "Ã" if not followed by corruption bytes', () => {
    // The regex is Ã[¡©\xad³º£µ§] and Â[¢ª´]
    // So simple Ã or Â followed by space or standard letters should be fine
    expect(hasBrokenEncoding('O time A venceu.')).toBe(false);
    expect(hasBrokenEncoding('Ã - Letra nasal.')).toBe(false);
    expect(hasBrokenEncoding('A Ângela chegou.')).toBe(false);
  });
});
