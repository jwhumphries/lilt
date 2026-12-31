import {useState} from 'react';
import {useDeleteTag} from '../../api/tags';
import type {DocumentSummary, Tag} from '../../api/types';
import {ConfirmDialog} from './ConfirmDialog';
import {count} from './documentText';
import {whyFailed} from './problems';
import {TagForm} from './TagForm';
import {TagPicker} from './TagPicker';

interface TagEditorProps {
  document: DocumentSummary;
  documents: DocumentSummary[];
  problem: string;
  onProblem: (problem: string) => void;
  onClose: () => void;
}

interface View {
  name: 'pick' | 'edit' | 'delete';
  tag: Tag | null;
}

export function TagEditor({
  document,
  documents,
  problem,
  onProblem,
  onClose,
}: TagEditorProps) {
  const [view, setView] = useState<View>({name: 'pick', tag: null});
  const {name, tag} = view;
  const deleteTag = useDeleteTag();

  function show(name: View['name'], tag: Tag) {
    onProblem('');
    setView({name, tag});
  }

  if (tag && name === 'edit') {
    return (
      <TagForm
        tag={tag}
        onDelete={() => show('delete', tag)}
        onClose={() => show('pick', tag)}
      />
    );
  }

  if (tag && name === 'delete') {
    const tagged = documents.filter(({tags}) =>
      tags.some(({id}) => id === tag.id),
    ).length;
    return (
      <ConfirmDialog
        title={`Delete the tag “${tag.name}”?`}
        cancel="Keep tag"
        confirm="Delete tag"
        onClose={() => show('pick', tag)}
        onConfirm={() => {
          show('pick', tag);
          deleteTag
            .mutateAsync(tag.id)
            .catch((error: unknown) =>
              onProblem(`“${tag.name}” was not deleted. ${whyFailed(error)}`),
            );
        }}
      >
        {tagged === 0
          ? 'No document has it.'
          : `${count(tagged, 'document')} ${tagged === 1 ? 'has' : 'have'} it. Only the tag goes; the ${tagged === 1 ? 'document stays' : 'documents stay'}.`}
      </ConfirmDialog>
    );
  }

  return (
    <TagPicker
      document={document}
      startAt={tag}
      problem={problem}
      onProblem={onProblem}
      onEdit={tag => show('edit', tag)}
      onDelete={tag => show('delete', tag)}
      onClose={onClose}
    />
  );
}
