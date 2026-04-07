import { useEffect, useState, useRef } from 'react';
import { useRoute, Link } from 'wouter';
import {
  ArrowLeft, Send, FileText, Database, CornerDownLeft,
  AlertCircle, Bot, User, Loader2, BarChart2, MessageSquare, X
} from 'lucide-react';
import {
  BarChart, Bar, LineChart, Line, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer
} from 'recharts';
import {
  useGetDocument, getGetDocumentQueryKey,
  useGetChatHistory, getGetChatHistoryQueryKey,
  useAskQuestion
} from '@workspace/api-client-react';
import { useQueryClient } from '@tanstack/react-query';

import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';
import { useToast } from '@/hooks/use-toast';
import { analytics } from '@/lib/firebase';
import { logEvent } from 'firebase/analytics';

const CHART_COLORS = ['#6366f1', '#8b5cf6', '#06b6d4', '#10b981', '#f59e0b', '#ef4444', '#ec4899'];

interface ChartData {
  type: 'bar' | 'line' | 'pie';
  title?: string;
  labels: string[];
  datasets: { label: string; data: number[] }[];
}

function parseChartData(text: string): { cleanText: string; chartData: ChartData | null } {
  const match = text.match(/\[CHART_DATA\]([\s\S]*?)\[\/CHART_DATA\]/);
  if (!match) return { cleanText: text, chartData: null };
  try {
    const chartData = JSON.parse(match[1].trim()) as ChartData;
    const cleanText = text.replace(/\[CHART_DATA\][\s\S]*?\[\/CHART_DATA\]/, '').trim();
    return { cleanText, chartData };
  } catch {
    return { cleanText: text, chartData: null };
  }
}

function ChartRenderer({ data }: { data: ChartData }) {
  const chartData = data.labels.map((label, i) => {
    const point: Record<string, string | number> = { name: label };
    data.datasets.forEach(ds => { point[ds.label] = ds.data[i] ?? 0; });
    return point;
  });

  if (data.type === 'pie' && data.datasets[0]) {
    const pieData = data.labels.map((label, i) => ({
      name: label,
      value: data.datasets[0].data[i] ?? 0,
    }));
    return (
      <div className="mt-3 bg-card border border-border rounded-xl p-4">
        {data.title && <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">{data.title}</p>}
        <ResponsiveContainer width="100%" height={220}>
          <PieChart>
            <Pie data={pieData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={80} label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}>
              {pieData.map((_, index) => (
                <Cell key={index} fill={CHART_COLORS[index % CHART_COLORS.length]} />
              ))}
            </Pie>
            <Tooltip contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: '8px', fontSize: '12px' }} />
            <Legend wrapperStyle={{ fontSize: '11px' }} />
          </PieChart>
        </ResponsiveContainer>
      </div>
    );
  }

  if (data.type === 'line') {
    return (
      <div className="mt-3 bg-card border border-border rounded-xl p-4">
        {data.title && <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">{data.title}</p>}
        <ResponsiveContainer width="100%" height={220}>
          <LineChart data={chartData} margin={{ top: 4, right: 16, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
            <XAxis dataKey="name" tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} />
            <YAxis tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} />
            <Tooltip contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: '8px', fontSize: '12px' }} />
            <Legend wrapperStyle={{ fontSize: '11px' }} />
            {data.datasets.map((ds, i) => (
              <Line key={ds.label} type="monotone" dataKey={ds.label} stroke={CHART_COLORS[i % CHART_COLORS.length]} strokeWidth={2} dot={{ r: 3 }} />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
    );
  }

  return (
    <div className="mt-3 bg-card border border-border rounded-xl p-4">
      {data.title && <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">{data.title}</p>}
      <ResponsiveContainer width="100%" height={220}>
        <BarChart data={chartData} margin={{ top: 4, right: 16, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
          <XAxis dataKey="name" tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} />
          <YAxis tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} />
          <Tooltip contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: '8px', fontSize: '12px' }} />
          <Legend wrapperStyle={{ fontSize: '11px' }} />
          {data.datasets.map((ds, i) => (
            <Bar key={ds.label} dataKey={ds.label} fill={CHART_COLORS[i % CHART_COLORS.length]} radius={[3, 3, 0, 0]} />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

const CHART_SYSTEM_SUFFIX = `

After your answer, if there is any numerical, statistical, or comparative data in your response that can be visualized, append a chart block in this EXACT format (do not add any text after the closing tag):

[CHART_DATA]
{
  "type": "bar",
  "title": "Chart title here",
  "labels": ["Label1", "Label2", "Label3"],
  "datasets": [{"label": "Series Name", "data": [10, 20, 30]}]
}
[/CHART_DATA]

Use "bar" for comparisons, "line" for trends over time, "pie" for proportions. If there is no numerical data to chart, do not include this block at all.`;

export default function ChatPage() {
  const [, params] = useRoute('/chat/:documentId');
  const documentId = params?.documentId || '';
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [input, setInput] = useState('');
  const [chartMode, setChartMode] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (analytics) {
      logEvent(analytics, 'page_view', { page_path: `/chat/${documentId}` });
    }
  }, [documentId]);

  const { data: document, isLoading: isLoadingDoc } = useGetDocument(documentId, {
    query: { enabled: !!documentId, queryKey: getGetDocumentQueryKey(documentId) }
  });

  const { data: chatHistory, isLoading: isLoadingHistory } = useGetChatHistory(documentId, {
    query: { enabled: !!documentId, queryKey: getGetChatHistoryQueryKey(documentId) }
  });

  const askQuestionMutation = useAskQuestion();

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [chatHistory, askQuestionMutation.isPending]);

  const handleSend = () => {
    if (!input.trim() || !documentId) return;

    const questionText = input.trim();
    const finalQuestion = chartMode ? questionText + CHART_SYSTEM_SUFFIX : questionText;
    setInput('');

    setTimeout(() => { inputRef.current?.focus(); }, 10);

    askQuestionMutation.mutate(
      { data: { question: finalQuestion, documentId } },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getGetChatHistoryQueryKey(documentId) });
        },
        onError: () => {
          toast({
            variant: "destructive",
            title: "Error",
            description: "Failed to get an answer. Please try again.",
          });
          setInput(questionText);
        }
      }
    );
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div className="flex flex-col h-screen max-h-[100dvh] bg-background text-foreground dark">
      {/* Header */}
      <header className="shrink-0 h-14 border-b border-border bg-card/50 flex items-center px-4 justify-between">
        <div className="flex items-center gap-3 overflow-hidden">
          <Button variant="ghost" size="icon" asChild className="shrink-0 -ml-2 text-muted-foreground">
            <Link href="/">
              <ArrowLeft className="h-5 w-5" />
            </Link>
          </Button>
          <div className="h-6 w-px bg-border shrink-0" />
          {isLoadingDoc ? (
            <Skeleton className="h-6 w-48" />
          ) : document ? (
            <div className="flex items-center gap-3 overflow-hidden">
              <div className="bg-primary/10 p-1.5 rounded text-primary shrink-0">
                <FileText className="h-4 w-4" />
              </div>
              <h1 className="font-medium text-sm truncate">{document.name}</h1>
              {document.status === 'processing' && (
                <Badge variant="outline" className="bg-yellow-500/10 text-yellow-600 border-yellow-500/20 h-5 text-[10px] uppercase tracking-wider shrink-0 px-1.5">
                  Processing
                </Badge>
              )}
            </div>
          ) : (
            <span className="text-muted-foreground text-sm font-medium">Document not found</span>
          )}
        </div>

        {/* Chart mode badge in header */}
        {chartMode && (
          <div className="flex items-center gap-1.5 bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 rounded-full px-3 py-1 text-xs font-medium">
            <BarChart2 className="h-3.5 w-3.5" />
            Chart mode on
            <button onClick={() => setChartMode(false)} className="ml-0.5 hover:text-indigo-200 transition-colors">
              <X className="h-3 w-3" />
            </button>
          </div>
        )}
      </header>

      {/* Chat Area */}
      <main className="flex-1 overflow-y-auto bg-background/50 flex flex-col">
        <div className="flex-1 container max-w-3xl mx-auto w-full px-4 py-6">
          {isLoadingHistory ? (
            <div className="space-y-6">
              <Skeleton className="h-24 w-3/4 ml-auto rounded-2xl rounded-tr-sm" />
              <Skeleton className="h-32 w-3/4 rounded-2xl rounded-tl-sm" />
            </div>
          ) : chatHistory?.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center space-y-4 my-12">
              <div className="bg-accent/50 p-6 rounded-full">
                <Database className="h-10 w-10 text-primary/60" />
              </div>
              <div>
                <h3 className="font-medium text-lg">Ask anything</h3>
                <p className="text-muted-foreground text-sm max-w-sm mt-1">
                  The AI has read your document and is ready to answer questions. Enable Chart mode to visualize numerical data.
                </p>
              </div>
              <div className="flex items-center gap-2 text-xs text-muted-foreground bg-accent/40 px-4 py-2 rounded-full">
                <BarChart2 className="h-3.5 w-3.5 text-indigo-400" />
                Tip: Toggle Chart mode to get visual charts alongside answers
              </div>
            </div>
          ) : (
            <div className="space-y-8 pb-4">
              {chatHistory?.map((msg) => {
                const displayQuestion = msg.question.replace(CHART_SYSTEM_SUFFIX, '').trim();
                const { cleanText, chartData } = parseChartData(msg.answer);
                return (
                  <div key={msg.id} className="space-y-6">
                    {/* User Question */}
                    <div className="flex gap-4 justify-end">
                      <div className="bg-primary text-primary-foreground px-5 py-3.5 rounded-2xl rounded-tr-sm max-w-[85%] text-sm shadow-sm">
                        <p className="whitespace-pre-wrap">{displayQuestion}</p>
                      </div>
                      <div className="shrink-0 bg-accent h-8 w-8 rounded-full flex items-center justify-center mt-1">
                        <User className="h-4 w-4 text-muted-foreground" />
                      </div>
                    </div>

                    {/* AI Answer */}
                    <div className="flex gap-4">
                      <div className="shrink-0 bg-primary/10 h-8 w-8 rounded-full flex items-center justify-center mt-1 border border-primary/20">
                        <Bot className="h-4 w-4 text-primary" />
                      </div>
                      <div className="flex-1 space-y-2 min-w-0">
                        <div className="bg-card border border-border px-5 py-4 rounded-2xl rounded-tl-sm text-sm shadow-sm text-card-foreground">
                          <p className="whitespace-pre-wrap leading-relaxed">{cleanText}</p>
                        </div>

                        {/* Chart */}
                        {chartData && <ChartRenderer data={chartData} />}

                        {/* Sources Accordion */}
                        {msg.sources && msg.sources.length > 0 && (
                          <div className="pl-1">
                            <Accordion type="single" collapsible className="w-full">
                              <AccordionItem value="sources" className="border-none">
                                <AccordionTrigger className="py-1 text-xs text-muted-foreground hover:text-foreground [&[data-state=open]>svg]:rotate-90">
                                  <div className="flex items-center gap-1.5">
                                    <CornerDownLeft className="h-3 w-3" />
                                    <span>View {msg.sources.length} retrieved sources</span>
                                  </div>
                                </AccordionTrigger>
                                <AccordionContent className="pt-2 pb-0">
                                  <div className="space-y-2">
                                    {msg.sources.map((source, idx) => (
                                      <div key={idx} className="bg-accent/50 rounded-md p-3 text-xs font-mono text-muted-foreground border border-border/50">
                                        <div className="flex items-center gap-2 mb-1.5 text-[10px] uppercase tracking-wider text-primary/70 font-sans font-semibold">
                                          <FileText className="h-3 w-3" /> Source {idx + 1}
                                        </div>
                                        <p className="line-clamp-4 hover:line-clamp-none transition-all">{source}</p>
                                      </div>
                                    ))}
                                  </div>
                                </AccordionContent>
                              </AccordionItem>
                            </Accordion>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}

              {/* Thinking Indicator */}
              {askQuestionMutation.isPending && (
                <div className="flex gap-4">
                  <div className="shrink-0 bg-primary/10 h-8 w-8 rounded-full flex items-center justify-center mt-1 border border-primary/20">
                    <Bot className="h-4 w-4 text-primary" />
                  </div>
                  <div className="bg-card border border-border px-5 py-4 rounded-2xl rounded-tl-sm shadow-sm flex items-center gap-2">
                    <div className="flex space-x-1 items-center">
                      <div className="w-1.5 h-1.5 bg-primary/50 rounded-full animate-bounce [animation-delay:-0.3s]"></div>
                      <div className="w-1.5 h-1.5 bg-primary/50 rounded-full animate-bounce [animation-delay:-0.15s]"></div>
                      <div className="w-1.5 h-1.5 bg-primary/50 rounded-full animate-bounce"></div>
                    </div>
                    <span className="text-xs text-muted-foreground font-medium ml-1">
                      {chartMode ? 'Generating answer and chart...' : 'Thinking...'}
                    </span>
                  </div>
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>
          )}
        </div>
      </main>

      {/* Input Area */}
      <footer className="shrink-0 p-4 bg-card/80 border-t border-border backdrop-blur supports-[backdrop-filter]:bg-card/60">
        <div className="container max-w-3xl mx-auto">
          {/* Toolbar */}
          <div className="flex items-center gap-2 mb-2">
            <button
              data-testid="toggle-chart-mode"
              onClick={() => setChartMode((v) => !v)}
              disabled={document?.status !== 'ready'}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-all ${
                chartMode
                  ? 'bg-indigo-500/15 text-indigo-400 border-indigo-500/30 hover:bg-indigo-500/20'
                  : 'bg-accent/50 text-muted-foreground border-border hover:bg-accent hover:text-foreground'
              } disabled:opacity-40 disabled:cursor-not-allowed`}
            >
              {chartMode ? <BarChart2 className="h-3.5 w-3.5" /> : <BarChart2 className="h-3.5 w-3.5" />}
              Chart
            </button>
            <button
              onClick={() => setChartMode(false)}
              disabled={document?.status !== 'ready'}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-all ${
                !chartMode
                  ? 'bg-primary/10 text-primary border-primary/20'
                  : 'bg-accent/50 text-muted-foreground border-border hover:bg-accent hover:text-foreground'
              } disabled:opacity-40 disabled:cursor-not-allowed`}
            >
              <MessageSquare className="h-3.5 w-3.5" />
              Text
            </button>
            {chartMode && (
              <span className="text-[10px] text-muted-foreground ml-auto">
                Numerical data in answers will be visualized as a chart
              </span>
            )}
          </div>

          {/* Input */}
          <div className="relative flex items-end shadow-sm">
            <Textarea
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={chartMode ? "Ask about numbers, stats, or comparisons..." : "Ask a question about this document..."}
              className="min-h-[56px] w-full resize-none bg-background pr-14 py-4 rounded-xl text-sm border-border focus-visible:ring-1 focus-visible:ring-primary/50"
              rows={1}
              disabled={askQuestionMutation.isPending || document?.status !== 'ready'}
            />
            <Button
              size="icon"
              data-testid="button-send"
              className="absolute right-2 bottom-2 h-10 w-10 rounded-lg shrink-0"
              onClick={handleSend}
              disabled={!input.trim() || askQuestionMutation.isPending || document?.status !== 'ready'}
            >
              {askQuestionMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
            </Button>
          </div>

          {document?.status === 'processing' && (
            <p className="text-xs text-yellow-500 mt-2 text-center flex items-center justify-center gap-1.5">
              <Loader2 className="h-3 w-3 animate-spin" /> Document is processing. Chat will be enabled when ready.
            </p>
          )}
          {document?.status === 'error' && (
            <p className="text-xs text-destructive mt-2 text-center flex items-center justify-center gap-1.5">
              <AlertCircle className="h-3 w-3" /> Document processing failed. Please delete and upload again.
            </p>
          )}
          <p className="text-[10px] text-center text-muted-foreground mt-2 font-medium tracking-wide">
            AI responses are generated based on document context only.
          </p>
        </div>
      </footer>
    </div>
  );
}
