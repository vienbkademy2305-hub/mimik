import { type AiNote, forgetCorrections, parseCorrections, parseNotes } from '@mimik/core/capture/ai/training';
import { i18n, localStorage } from '@mimik/core/env';
import { GraduationCap, Plus, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { SettingsCard } from '../../common/components/SettingsCard';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';

/** Notes per screen and the captions learned from edits. Saves on every change, apart from the other settings. */
export function AiTrainingSettings() {
  const [notes, setNotes] = useState<AiNote[] | null>(null);
  const [learned, setLearned] = useState(0);

  useEffect(() => {
    void localStorage.get(['aiNotes', 'aiCorrections']).then((stored) => {
      setNotes(parseNotes(stored.aiNotes));
      setLearned(parseCorrections(stored.aiCorrections).length);
    });
  }, []);

  // Nothing is editable until the stored notes are in, so an early click cannot overwrite them.
  if (!notes) return null;

  const save = (next: AiNote[]) => {
    setNotes(next);
    void localStorage.set({ aiNotes: next });
  };
  const change = (id: string, patch: Partial<AiNote>) =>
    save(notes.map((note) => (note.id === id ? { ...note, ...patch } : note)));

  return (
    <SettingsCard icon={GraduationCap} title={i18n.t('training.title')} hint={i18n.t('training.hint')}>
      {notes.map((note) => (
        <div key={note.id} className="border border-border rounded-lg p-2 space-y-1.5">
          <div className="flex items-center gap-1.5">
            <Input
              className="h-8 text-[13px] rounded-lg border-border"
              value={note.match}
              aria-label={i18n.t('training.match')}
              placeholder={i18n.t('training.matchPlaceholder')}
              onChange={(e) => change(note.id, { match: e.target.value })}
            />
            <Button
              variant="ghost"
              size="sm"
              aria-label={i18n.t('training.remove')}
              onClick={() => save(notes.filter((n) => n.id !== note.id))}
            >
              <Trash2 size={12} />
            </Button>
          </div>
          <textarea
            className="w-full min-h-16 rounded-lg border border-border bg-transparent px-2 py-1 text-[13px] text-foreground outline-none focus-visible:border-accent placeholder:text-muted-foreground"
            value={note.text}
            aria-label={i18n.t('training.title')}
            placeholder={i18n.t('training.textPlaceholder')}
            onChange={(e) => change(note.id, { text: e.target.value })}
          />
        </div>
      ))}

      <Button
        variant="outline"
        size="sm"
        className="w-full rounded-lg bg-card text-[11px] font-semibold"
        onClick={() => save([...notes, { id: crypto.randomUUID(), match: '', text: '' }])}
      >
        <Plus size={12} />
        {i18n.t('training.add')}
      </Button>

      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] text-muted-foreground">{i18n.t('training.learned', [String(learned)])}</span>
        {learned > 0 && (
          <Button variant="ghost" size="sm" onClick={() => void forgetCorrections().then(() => setLearned(0))}>
            {i18n.t('training.forget')}
          </Button>
        )}
      </div>
    </SettingsCard>
  );
}
