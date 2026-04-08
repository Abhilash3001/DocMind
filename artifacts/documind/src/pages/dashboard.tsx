import { useEffect, useState, useRef, useCallback } from 'react';
import { Link, useLocation } from 'wouter';
import { format } from 'date-fns';
import {
  FileText, Trash2, ArrowRight, AlertCircle, Clock,
  CheckCircle2, FileArchive, Activity, Loader2,
} from 'lucide-react';
import { FileUpload } from '@/components/ui/file-upload';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/hooks/use-toast';
import { analytics } from '@/lib/firebase';
import { logEvent } from 'firebase/analytics';
import {
  subscribeDocuments,
  saveDocument,
  updateDocumentStatus,
  deleteFirestoreDocument,
  type FirestoreDocument,
} from '@/lib/firestore';

function formatBytes(bytes: number, decimals = 2) {
  if (!+bytes) return '0 Bytes';
  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(dm))} ${sizes[i]}`;
}

export default function Dashboard() {
  const { toast } = useToast();
  const [, setLocation] = useLocation();
  const [documents, setDocuments] = useState<FirestoreDocument[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const pollingTimers = useRef<Map<string, ReturnType<typeof setInterval>>>(new Map());

  useEffect(() => {
    if (analytics) logEvent(analytics, 'page_view', { page_path: '/' });
  }, []);

  useEffect(() => {
    const unsub = subscribeDocuments((docs) => {
      setDocuments(docs);
      setIsLoading(false);
    });
    return unsub;
  }, []);

  const startPollingStatus = useCallback((documentId: string) => {
    if (pollingTimers.current.has(documentId)) return;
    const timer = setInterval(async () => {
      try {
        const res = await fetch(`${import.meta.env.BASE_URL}api/documents/${documentId}`);
        if (!res.ok) return;
        const data = await res.json() as { status: string; chunkCount: number };
        if (data.status === 'ready' || data.status === 'error') {
          clearInterval(timer);
          pollingTimers.current.delete(documentId);
          await updateDocumentStatus(
            documentId,
            data.status as 'ready' | 'error',
            data.chunkCount
          );
        }
      } catch {
        // silently retry
      }
    }, 1500);
    pollingTimers.current.set(documentId, timer);
  }, []);

  useEffect(() => {
    documents.forEach((doc) => {
      if (doc.status === 'processing') startPollingStatus(doc.id);
    });
  }, [documents, startPollingStatus]);

  useEffect(() => {
    const timers = pollingTimers.current;
    return () => { timers.forEach(clearInterval); };
  }, []);

  const handleUpload = async (file: File) => {
    const formData = new FormData();
    formData.append('file', file);

    try {
      const response = await fetch(`${import.meta.env.BASE_URL}api/upload`, {
        method: 'POST',
        body: formData,
      });
      if (!response.ok) throw new Error('Upload failed');
      const { documentId } = await response.json() as { documentId: string };

      await saveDocument({
        id: documentId,
        name: file.name,
        size: file.size,
        mimeType: file.type,
        uploadedAt: new Date().toISOString(),
        status: 'processing',
        chunkCount: 0,
      });

      startPollingStatus(documentId);

      toast({
        title: 'Document uploaded',
        description: `${file.name} is being processed.`,
      });
    } catch {
      toast({
        variant: 'destructive',
        title: 'Upload failed',
        description: 'There was a problem uploading your document.',
      });
      throw new Error('Upload failed');
    }
  };

  const handleDelete = async (id: string, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDeletingId(id);
    try {
      await fetch(`${import.meta.env.BASE_URL}api/documents/${id}`, { method: 'DELETE' });
      await deleteFirestoreDocument(id);
      const timer = pollingTimers.current.get(id);
      if (timer) { clearInterval(timer); pollingTimers.current.delete(id); }
      toast({ title: 'Document deleted', description: 'The document has been removed.' });
    } catch {
      toast({ variant: 'destructive', title: 'Delete failed', description: 'Could not delete the document.' });
    } finally {
      setDeletingId(null);
    }
  };

  const totalDocs = documents.length;
  const readyDocs = documents.filter((d) => d.status === 'ready').length;
  const totalChunks = documents.reduce((acc, doc) => acc + (doc.chunkCount || 0), 0);

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col dark">
      <header className="border-b border-border bg-card/50 backdrop-blur supports-[backdrop-filter]:bg-background/60 sticky top-0 z-10">
        <div className="container mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="bg-primary/10 p-2 rounded-lg text-primary">
              <FileArchive className="h-5 w-5" />
            </div>
            <h1 className="text-xl font-semibold tracking-tight">DocuMind AI</h1>
          </div>
          <Badge variant="outline" className="gap-1.5 font-normal">
            <div className="h-2 w-2 rounded-full bg-orange-400" />
            Firebase
          </Badge>
        </div>
      </header>

      <main className="flex-1 container mx-auto px-4 py-8 max-w-5xl space-y-8">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Card className="bg-card shadow-sm border-border/50">
            <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
              <CardTitle className="text-sm font-medium text-muted-foreground">Total Documents</CardTitle>
              <FileText className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {isLoading ? <Skeleton className="h-8 w-16" /> : totalDocs}
              </div>
            </CardContent>
          </Card>
          <Card className="bg-card shadow-sm border-border/50">
            <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
              <CardTitle className="text-sm font-medium text-muted-foreground">Ready for Chat</CardTitle>
              <CheckCircle2 className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {isLoading ? <Skeleton className="h-8 w-16" /> : readyDocs}
              </div>
            </CardContent>
          </Card>
          <Card className="bg-card shadow-sm border-border/50">
            <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
              <CardTitle className="text-sm font-medium text-muted-foreground">Knowledge Chunks</CardTitle>
              <Activity className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {isLoading ? <Skeleton className="h-8 w-16" /> : totalChunks}
              </div>
            </CardContent>
          </Card>
        </div>

        <section>
          <div className="mb-6">
            <h2 className="text-lg font-semibold mb-1">Upload Document</h2>
            <p className="text-sm text-muted-foreground">Add new PDFs or text files to your workspace</p>
          </div>
          <FileUpload onUpload={handleUpload} isUploading={false} />
        </section>

        <section>
          <div className="mb-6">
            <h2 className="text-lg font-semibold mb-1">Your Knowledge Base</h2>
            <p className="text-sm text-muted-foreground">Documents stored in Firestore — available for retrieval and chat</p>
          </div>

          {isLoading ? (
            <div className="space-y-3">
              {[1, 2, 3].map((i) => <Skeleton key={i} className="h-20 w-full rounded-xl" />)}
            </div>
          ) : documents.length === 0 ? (
            <div className="text-center py-12 border-2 border-dashed rounded-xl border-border bg-accent/20">
              <FileText className="mx-auto h-12 w-12 text-muted-foreground/50 mb-3" />
              <h3 className="text-base font-medium">No documents yet</h3>
              <p className="text-sm text-muted-foreground mt-1">Upload your first document above to get started.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {documents.map((doc) => (
                <Link key={doc.id} href={`/chat/${doc.id}`}>
                  <Card className="group cursor-pointer hover:border-primary/50 transition-all shadow-sm hover:shadow-md">
                    <div className="p-4 flex items-center gap-4">
                      <div className="bg-primary/10 p-3 rounded-lg">
                        <FileText className="h-5 w-5 text-primary" />
                      </div>

                      <div className="flex-1 min-w-0">
                        <h3 className="text-base font-medium truncate mb-1 group-hover:text-primary transition-colors">
                          {doc.name}
                        </h3>
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted-foreground">
                          <span className="flex items-center gap-1.5">
                            <Clock className="h-3.5 w-3.5" />
                            {format(new Date(doc.uploadedAt), 'MMM d, yyyy')}
                          </span>
                          <span>{formatBytes(doc.size)}</span>
                          {doc.chunkCount > 0 && <span>{doc.chunkCount} chunks</span>}
                        </div>
                      </div>

                      <div className="flex items-center gap-4">
                        {doc.status === 'processing' && (
                          <Badge variant="outline" className="bg-yellow-500/10 text-yellow-600 border-yellow-500/20 gap-1.5">
                            <Loader2 className="h-3 w-3 animate-spin" /> Processing
                          </Badge>
                        )}
                        {doc.status === 'ready' && (
                          <Badge variant="outline" className="bg-green-500/10 text-green-600 border-green-500/20">
                            Ready
                          </Badge>
                        )}
                        {doc.status === 'error' && (
                          <Badge variant="outline" className="bg-red-500/10 text-red-600 border-red-500/20 gap-1.5">
                            <AlertCircle className="h-3 w-3" /> Error
                          </Badge>
                        )}

                        <div className="flex items-center gap-2">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="opacity-0 group-hover:opacity-100 transition-opacity text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                            onClick={(e) => handleDelete(doc.id, e)}
                            disabled={deletingId === doc.id}
                          >
                            {deletingId === doc.id
                              ? <Loader2 className="h-4 w-4 animate-spin" />
                              : <Trash2 className="h-4 w-4" />}
                          </Button>
                          <Button variant="ghost" size="icon" className="text-muted-foreground">
                            <ArrowRight className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                    </div>
                  </Card>
                </Link>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
