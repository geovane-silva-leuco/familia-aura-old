import { useState, useRef } from 'react';
import { Upload, FileText, Loader2, CheckCircle, AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { useQueryClient } from '@tanstack/react-query';
import * as XLSX from 'xlsx';

interface UploadResult {
  bankName: string;
  totalInFile: number;
  inserted: number;
  duplicatesSkipped: number;
  categorized: number;
  uncategorized: number;
}

export const hasBrokenEncoding = (text: string) => {
  // Broad mojibake detection:
  // 1. Replacement character from failed decoding
  if (text.includes('\ufffd')) return true;
  
  // 2. Common Latin-1 to UTF-8 corruption patterns (Portuguese specific)
  const mojibakePattern = /Ã[¡©\xad³º£µ§]|Â[¢ª´]/;
  if (mojibakePattern.test(text)) return true;

  // 3. Heuristic: Unreasonable ratio of non-printable/weird characters
  const suspiciousChars = text.match(/[^\x20-\x7E\sÀ-ÿ]/g);
  if (suspiciousChars && suspiciousChars.length / text.length > 0.05) return true;

  return false;
};

export const decodeTextBuffer = (buffer: ArrayBuffer) => {
  // 1. Try UTF-8 (Strict)
  try {
    const utf8Decoder = new TextDecoder('utf-8', { fatal: true });
    const utf8 = utf8Decoder.decode(buffer);
    if (!hasBrokenEncoding(utf8)) return utf8;
  } catch (e) {
    // UTF-8 failed
  }

  // 2. Try Latin-1 (ISO-8859-1)
  const latin1 = new TextDecoder('iso-8859-1').decode(buffer);
  if (!hasBrokenEncoding(latin1)) return latin1;

  // 3. Try Windows-1252
  const windows1252 = new TextDecoder('windows-1252').decode(buffer);
  if (!hasBrokenEncoding(windows1252)) return windows1252;

  // If all plausible decodings look broken
  throw new Error('Falha na detecção de codificação: o arquivo parece estar corrompido ou usa um formato não suportado.');
};

export const StatementUpload = () => {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [bankName, setBankName] = useState('');
  const [result, setResult] = useState<UploadResult | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  const readFileContent = async (file: File): Promise<{ content: string; isPdf: boolean }> => {
    const ext = file.name.split('.').pop()?.toLowerCase();

    if (ext === 'csv' || ext === 'txt') {
      const buffer = await file.arrayBuffer();
      return { content: decodeTextBuffer(buffer), isPdf: false };
    }

    if (ext === 'xlsx' || ext === 'xls') {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: 'array' });
      const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
      return { content: XLSX.utils.sheet_to_csv(firstSheet, { FS: ';' }), isPdf: false };
    }

    if (ext === 'pdf') {
      const buffer = await file.arrayBuffer();
      const base64 = btoa(
        new Uint8Array(buffer).reduce((data, byte) => data + String.fromCharCode(byte), '')
      );
      return { content: base64, isPdf: true };
    }

    throw new Error('Formato não suportado. Use PDF, CSV, TXT, XLS ou XLSX.');
  };

  const handleUpload = async () => {
    if (!selectedFile || !user) return;
    setUploading(true);
    setResult(null);

    try {
      const { content: fileContent, isPdf } = await readFileContent(selectedFile);

      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error('Sessão expirada');

      const projectId = import.meta.env.VITE_SUPABASE_PROJECT_ID;
      const res = await fetch(
        `https://${projectId}.supabase.co/functions/v1/process-statement`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${session.access_token}`,
          },
          body: JSON.stringify({
            fileContent,
            fileName: selectedFile.name,
            accountName: bankName || undefined,
            isPdf,
          }),
        }
      );

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao processar');

      setResult(data);
      queryClient.invalidateQueries({ queryKey: ['accounts'] });
      queryClient.invalidateQueries({ queryKey: ['transactions'] });
      queryClient.invalidateQueries({ queryKey: ['activity_logs'] });
      toast.success(`${data.inserted} lançamentos importados!`);
    } catch (err) {
      const error = err as Error;
      toast.error(error.message);
    } finally {
      setUploading(false);
    }
  };

  const reset = () => {
    setSelectedFile(null);
    setBankName('');
    setResult(null);
    if (fileRef.current) fileRef.current.value = '';
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) reset(); }}>
      <DialogTrigger asChild>
        <Button variant="outline" className="gap-2 rounded-xl" size="sm">
          <Upload className="w-4 h-4" /> Importar extrato
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileText className="w-5 h-5 text-primary" /> Importar extrato bancário
          </DialogTitle>
        </DialogHeader>

        {result ? (
          <div className="space-y-4 mt-4">
            <div className="flex items-center gap-3 p-4 rounded-xl bg-primary/10">
              <CheckCircle className="w-8 h-8 text-primary flex-shrink-0" />
              <div>
                <p className="font-semibold text-foreground">Importação concluída!</p>
                <p className="text-sm text-muted-foreground">Banco: {result.bankName}</p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <Card className="p-3 text-center">
                <p className="text-2xl font-bold text-foreground">{result.totalInFile}</p>
                <p className="text-xs text-muted-foreground">Total no arquivo</p>
              </Card>
              <Card className="p-3 text-center">
                <p className="text-2xl font-bold text-primary">{result.inserted}</p>
                <p className="text-xs text-muted-foreground">Novos importados</p>
              </Card>
              <Card className="p-3 text-center">
                <p className="text-2xl font-bold text-muted-foreground">{result.duplicatesSkipped}</p>
                <p className="text-xs text-muted-foreground">Duplicados ignorados</p>
              </Card>
              <Card className="p-3 text-center">
                <p className="text-2xl font-bold text-accent">{result.uncategorized}</p>
                <p className="text-xs text-muted-foreground">Sem categoria</p>
              </Card>
            </div>

            {result.uncategorized > 0 && (
              <div className="flex items-start gap-2 p-3 rounded-lg bg-accent/10 text-sm">
                <AlertCircle className="w-4 h-4 text-accent mt-0.5 flex-shrink-0" />
                <p className="text-muted-foreground">
                  {result.uncategorized} lançamentos ficaram sem categoria. Você pode classificar manualmente nos lançamentos ou pedir à Aura.
                </p>
              </div>
            )}

            <Button onClick={() => { reset(); setOpen(false); }} className="w-full">Fechar</Button>
          </div>
        ) : (
          <div className="space-y-4 mt-4">
            <div>
              <Label>Arquivo do extrato</Label>
              <Input
                ref={fileRef}
                type="file"
                accept=".csv,.txt,.xls,.xlsx,.pdf"
                className="mt-1"
                onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
              />
              <p className="text-xs text-muted-foreground mt-1">Formatos: PDF, CSV, TXT, XLS, XLSX</p>
            </div>

            <div>
              <Label>Nome do banco (opcional)</Label>
              <Input
                value={bankName}
                onChange={(e) => setBankName(e.target.value)}
                placeholder="Ex: Nubank, Itaú (ou será deduzido do arquivo)"
                className="mt-1"
              />
            </div>

            <div className="p-3 rounded-lg bg-muted text-xs text-muted-foreground space-y-1">
              <p>✅ Lançamentos duplicados serão ignorados automaticamente</p>
              <p>✅ Se o banco não existir, será criado</p>
              <p>✅ Categorias serão deduzidas quando possível</p>
            </div>

            <Button
              onClick={handleUpload}
              disabled={!selectedFile || uploading}
              className="w-full gradient-primary text-primary-foreground"
            >
              {uploading ? (
                <><Loader2 className="w-4 h-4 animate-spin mr-2" /> Processando...</>
              ) : (
                <><Upload className="w-4 h-4 mr-2" /> Importar extrato</>
              )}
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};