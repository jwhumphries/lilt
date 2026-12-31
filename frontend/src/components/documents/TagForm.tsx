import {useId, useLayoutEffect, useRef, useState} from 'react';
import type {SubmitEvent} from 'react';
import {useUpdateTag} from '../../api/tags';
import type {Tag} from '../../api/types';
import {ModalDialog} from '../ModalDialog';
import {whyTagFailed} from './problems';
import {tagColor, tagColors} from './tagColors';

interface TagFormProps {
  tag: Tag;
  onDelete: () => void;
  onClose: () => void;
}

export function TagForm({tag, onDelete, onClose}: TagFormProps) {
  const id = useId();
  const nameRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(tag.name);
  const [color, setColor] = useState(tag.color);
  const {mutate, reset, isPending, error} = useUpdateTag();

  useLayoutEffect(() => {
    nameRef.current?.focus();
    nameRef.current?.select();
  }, []);

  function save(event: SubmitEvent) {
    event.preventDefault();
    if (!isPending) mutate({id: tag.id, name, color}, {onSuccess: onClose});
  }

  return (
    <ModalDialog label="Edit tag" onClose={onClose}>
      <form className="px-3 py-2" onSubmit={save}>
        <h2 className="text-[16px] font-semibold">Edit tag</h2>
        <label className="mt-4 block" htmlFor={`${id}-name`}>
          Name
        </label>
        <input
          ref={nameRef}
          id={`${id}-name`}
          type="text"
          autoComplete="off"
          aria-describedby={error ? `${id}-problem` : undefined}
          aria-invalid={error !== null}
          className="input mt-1 w-full text-[16px]"
          value={name}
          onChange={event => {
            setName(event.target.value);
            reset();
          }}
        />
        <fieldset className="mt-4">
          <legend>Colour</legend>
          <div className="mt-1 flex flex-wrap gap-x-3 gap-y-2">
            {tagColors.map(choice => (
              <label
                key={choice.name}
                className="flex cursor-pointer items-center gap-2 py-1"
                style={{color: tagColor(choice.color)}}
              >
                <input
                  type="radio"
                  name={`${id}-color`}
                  className="accent-current"
                  checked={color === choice.color}
                  onChange={() => setColor(choice.color)}
                />
                {choice.name}
              </label>
            ))}
          </div>
        </fieldset>
        {error && (
          <p id={`${id}-problem`} role="alert" className="mt-4 text-error">
            {whyTagFailed(error, name)}
          </p>
        )}
        <div className="mt-4 flex justify-end gap-2">
          <button
            type="button"
            className="btn btn-ghost mr-auto"
            onClick={onDelete}
          >
            Delete tag
          </button>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary">
            Save
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
