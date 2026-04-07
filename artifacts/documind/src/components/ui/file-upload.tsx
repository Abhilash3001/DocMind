import React, { useCallback, useState } from 'react';
import { UploadCloud, File, X, Loader2 } from 'lucide-react';
import { useDropzone } from 'react-dropzone';
import { cn } from '@/lib/utils';

interface FileUploadProps {
  onUpload: (file: File) => Promise<void>;
  isUploading: boolean;
}

export function FileUpload({ onUpload, isUploading }: FileUploadProps) {
  const [error, setError] = useState<string | null>(null);

  const onDrop = useCallback(async (acceptedFiles: File[]) => {
    setError(null);
    if (acceptedFiles.length === 0) return;
    
    const file = acceptedFiles[0];
    if (file.type !== 'application/pdf' && file.type !== 'text/plain') {
      setError('Only PDF and TXT files are supported.');
      return;
    }

    try {
      await onUpload(file);
    } catch (err) {
      setError('Failed to upload file. Please try again.');
    }
  }, [onUpload]);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      'application/pdf': ['.pdf'],
      'text/plain': ['.txt']
    },
    maxFiles: 1,
    disabled: isUploading
  });

  return (
    <div className="w-full">
      <div
        {...getRootProps()}
        className={cn(
          "relative border-2 border-dashed rounded-lg p-8 text-center transition-colors cursor-pointer flex flex-col items-center justify-center min-h-[200px]",
          isDragActive ? "border-primary bg-primary/5" : "border-border hover:border-primary/50 hover:bg-accent/50",
          isUploading && "opacity-50 cursor-not-allowed",
          error && "border-destructive bg-destructive/5"
        )}
      >
        <input {...getInputProps()} />
        
        {isUploading ? (
          <div className="flex flex-col items-center text-muted-foreground">
            <Loader2 className="h-10 w-10 animate-spin mb-4 text-primary" />
            <p className="text-sm font-medium">Uploading document...</p>
          </div>
        ) : (
          <div className="flex flex-col items-center text-muted-foreground">
            <div className="h-12 w-12 rounded-full bg-primary/10 flex items-center justify-center mb-4">
              <UploadCloud className="h-6 w-6 text-primary" />
            </div>
            <p className="text-base font-medium text-foreground mb-1">
              Click to upload or drag and drop
            </p>
            <p className="text-sm">PDF or TXT (max 10MB)</p>
          </div>
        )}
      </div>
      {error && (
        <p className="mt-2 text-sm text-destructive font-medium flex items-center">
          <X className="h-4 w-4 mr-1" /> {error}
        </p>
      )}
    </div>
  );
}
