import { createSignal } from 'solid-js';

function carriesFiles(event: DragEvent): boolean {
  return Array.from(event.dataTransfer?.types ?? []).includes('Files');
}

export function createDropTarget(onFile: (file: File) => void) {
  const [isDragging, setIsDragging] = createSignal(false);
  let depth = 0;

  const reset = () => {
    depth = 0;
    setIsDragging(false);
  };

  return {
    isDragging,
    onDragEnter(event: DragEvent) {
      if (!carriesFiles(event)) return;
      event.preventDefault();
      depth += 1;
      setIsDragging(true);
    },
    onDragOver(event: DragEvent) {
      if (!carriesFiles(event)) return;
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
    },
    onDragLeave() {
      depth = Math.max(0, depth - 1);
      if (depth === 0) setIsDragging(false);
    },
    onDrop(event: DragEvent) {
      event.preventDefault();
      reset();
      const file = event.dataTransfer?.files[0];
      if (file) onFile(file);
    },
  };
}
