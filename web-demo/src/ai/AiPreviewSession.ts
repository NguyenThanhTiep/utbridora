/** Shared suggestion state, scoped to the evidence and permission snapshot that produced it. */
export type PreviewTicket = {scope: string; sequence: number; signal: AbortSignal};
export class AiPreviewSession<T> {
  private scope = '';
  private sequence = 0;
  private controller?: AbortController;
  private baseline: Record<string, string> = {};
  private applied = new Map<string, string>();
  busy = false;
  error = '';
  preview?: {result: T; fields: Record<string, string>};
  syncScope(scope: string) { if (this.scope !== scope) {this.cancel(); this.scope = scope;} }
  cancel() {this.sequence++; this.controller?.abort(); this.busy = false; this.preview = undefined; this.error = ''; this.applied.clear();}
  begin(baseline: Record<string, string>, keepPreview=false): PreviewTicket {
    const previous=keepPreview?this.preview:undefined;
    this.cancel(); this.preview=previous; this.baseline = {...baseline}; this.controller = new AbortController(); this.busy = true;
    return {scope: this.scope, sequence: this.sequence, signal: this.controller.signal};
  }
  active(ticket: PreviewTicket) {return ticket.scope === this.scope && ticket.sequence === this.sequence && !ticket.signal.aborted;}
  finish(ticket: PreviewTicket, result: T, fields: Record<string, string>) {
    if (!this.active(ticket)) return false;
    this.busy = false; this.preview = {result, fields: {...fields}}; return true;
  }
  fail(ticket: PreviewTicket, error: string) {
    if (!this.active(ticket)) return false;
    this.busy = false; this.error = error; return true;
  }
  edit(field: string, value: string) {if (this.preview) this.preview.fields[field] = value;}
  get appliedCount() {return this.applied.size;}
  appliedValue(field: string) {return this.applied.get(field);}
  canApply(field: string, current: string) {
    return !this.busy && !!this.preview && !this.applied.has(field) && Object.hasOwn(this.baseline, field) && current === this.baseline[field];
  }
  apply(field: string, current: string) {
    if (!this.canApply(field, current)) return undefined;
    this.applied.set(field, this.preview!.fields[field]); return this.preview!.fields[field];
  }
}
