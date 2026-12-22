import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { MemoryRouter } from 'react-router';
import { describe, expect, test, vi } from 'vitest';
import { Avatar } from './Avatar.jsx';
import { Button, ButtonLink } from './Button.jsx';
import { Dialog } from './Dialog.jsx';
import { Field } from './Field.jsx';
import { Panel } from './Panel.jsx';
import { StatusMessage } from './StatusMessage.jsx';

describe('Field', () => {
  test('a field error is linked to its input', () => {
    render(<Field label="Email" name="email" error="Enter a valid email" />);
    const input = screen.getByLabelText('Email');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription('Enter a valid email');
  });

  test('the hint stays linked when there is also an error', () => {
    render(<Field label="Password" name="password" hint="At least 8 characters" error="Too short" />);
    expect(screen.getByLabelText('Password')).toHaveAccessibleDescription(
      'At least 8 characters Too short',
    );
  });

  test('a field without an error is not marked invalid', () => {
    render(<Field label="Email" name="email" type="email" />);
    const input = screen.getByLabelText('Email');
    expect(input).not.toHaveAttribute('aria-invalid');
    expect(input).not.toHaveAttribute('aria-describedby');
    expect(input).toHaveAttribute('type', 'email');
  });
});

describe('Field as a list', () => {
  test('shows its options and is linked to its error', () => {
    render(
      <Field label="Time zone" name="timeZone" as="select" error="Choose a time zone.">
        <option>UTC</option>
      </Field>,
    );
    const list = screen.getByRole('combobox', { name: 'Time zone' });
    expect(list).toHaveValue('UTC');
    expect(list).toHaveAccessibleDescription('Choose a time zone.');
  });
});

describe('Button', () => {
  test('a busy button cannot be pressed twice', async () => {
    const save = vi.fn();
    function SaveButton() {
      const [busy, setBusy] = useState(false);
      const press = () => {
        save();
        setBusy(true);
      };
      return (
        <Button busy={busy} onClick={press}>
          Save
        </Button>
      );
    }
    render(<SaveButton />);
    const button = screen.getByRole('button', { name: 'Save' });
    await userEvent.dblClick(button);
    expect(save).toHaveBeenCalledTimes(1);
    expect(button).toHaveAttribute('aria-disabled', 'true');
    expect(button).toHaveAttribute('aria-busy', 'true');
    expect(button).toHaveAccessibleName('Save');
  });

  test('a busy button keeps the keyboard focus', async () => {
    const { rerender } = render(<Button>Save</Button>);
    await userEvent.tab();
    rerender(<Button busy>Save</Button>);
    const button = screen.getByRole('button', { name: 'Save' });
    expect(button).toHaveFocus();
    expect(button).toBeEnabled();
  });

  test('a form cannot be submitted while its button is busy', async () => {
    const submit = vi.fn((event) => event.preventDefault());
    const form = (busy) => (
      <form onSubmit={submit}>
        <input aria-label="Name" />
        <Button type="submit" busy={busy}>
          Save
        </Button>
      </form>
    );
    const { rerender } = render(form(false));
    await userEvent.type(screen.getByLabelText('Name'), 'Sam{Enter}');
    expect(submit).toHaveBeenCalledTimes(1);

    rerender(form(true));
    await userEvent.type(screen.getByLabelText('Name'), '{Enter}');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(submit).toHaveBeenCalledTimes(1);
  });

  test('a disabled button is really disabled', () => {
    render(<Button disabled>Save</Button>);
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
  });

  test('buttons keep the classes they are given', () => {
    render(
      <MemoryRouter>
        <Button className="mt-4">Save</Button>
        <ButtonLink to="/" className="mt-4">
          Home
        </ButtonLink>
      </MemoryRouter>,
    );
    expect(screen.getByRole('button', { name: 'Save' })).toHaveClass('mt-4', 'min-h-11');
    expect(screen.getByRole('link', { name: 'Home' })).toHaveClass('mt-4', 'min-h-11');
  });
});

describe('Dialog', () => {
  function DialogExample({ onClose }) {
    const [open, setOpen] = useState(false);
    const close = () => {
      onClose();
      setOpen(false);
    };
    return (
      <>
        <button onClick={() => setOpen(true)}>Delete account</button>
        <Dialog open={open} title="Delete your account?" onClose={close}>
          <input aria-label="Display name" />
          <button onClick={close}>Keep account</button>
        </Dialog>
      </>
    );
  }

  test('the dialog closes with Escape and returns focus', async () => {
    const onClose = vi.fn();
    render(<DialogExample onClose={onClose} />);
    const opener = screen.getByRole('button', { name: 'Delete account' });
    await userEvent.click(opener);
    expect(screen.getByRole('dialog', { name: 'Delete your account?' })).toBeInTheDocument();
    expect(screen.getByLabelText('Display name')).toHaveFocus();

    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test('closing from inside tells the page once, and nothing typed is kept', async () => {
    const onClose = vi.fn();
    render(<DialogExample onClose={onClose} />);
    await userEvent.click(screen.getByRole('button', { name: 'Delete account' }));
    await userEvent.type(screen.getByLabelText('Display name'), 'Sam');
    await userEvent.click(screen.getByRole('button', { name: 'Keep account' }));
    expect(onClose).toHaveBeenCalledTimes(1);

    await userEvent.click(screen.getByRole('button', { name: 'Delete account' }));
    expect(screen.getByLabelText('Display name')).toHaveValue('');
  });
});

describe('A dialog that is busy or removed', () => {
  test('Escape and Close do nothing while a request is running', async () => {
    const onClose = vi.fn();
    const dialog = (busy) => (
      <Dialog open title="Delete your account?" busy={busy} onClose={onClose}>
        Are you sure?
      </Dialog>
    );
    const { rerender } = render(dialog(true));
    await userEvent.keyboard('{Escape}');
    await userEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();

    rerender(dialog(false));
    await userEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test('focus returns to the opener when the page removes an open dialog', async () => {
    function Page() {
      const [shown, setShown] = useState(false);
      return (
        <>
          <button onClick={() => setShown(true)}>Open</button>
          {shown && (
            <Dialog open title="Picture" onClose={() => {}}>
              <button onClick={() => setShown(false)}>Done</button>
            </Dialog>
          )}
        </>
      );
    }
    render(<Page />);
    await userEvent.click(screen.getByRole('button', { name: 'Open' }));
    await userEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Open' })).toHaveFocus();
  });
});

describe('Avatar', () => {
  test('an avatar without a picture shows the first letter', () => {
    const { container } = render(<Avatar name="sam" pictureUrl={null} />);
    expect(container).toHaveTextContent(/^S$/);
  });

  test('a picture that cannot be loaded gives way to the letter', () => {
    const { container } = render(<Avatar name="Sam" pictureUrl="/uploads/sam.webp" />);
    const picture = container.querySelector('img');
    expect(picture).toHaveAttribute('src', '/uploads/sam.webp');
    fireEvent.error(picture);
    expect(container).toHaveTextContent(/^S$/);
  });
});

describe('Panel', () => {
  test('a panel is a section named by its title', () => {
    render(<Panel title="Profile">Your name</Panel>);
    expect(screen.getByRole('region', { name: 'Profile' })).toHaveTextContent('Your name');
  });
});

describe('StatusMessage', () => {
  test('loading is announced in a region that was there before it', () => {
    const region = screen.getByRole('status');
    expect(region).toBeEmptyDOMElement();

    const { unmount } = render(<StatusMessage kind="loading">Loading your account</StatusMessage>);
    expect(screen.getByRole('status')).toBe(region);
    expect(region).toHaveTextContent('Loading your account');

    unmount();
    expect(region).toBeEmptyDOMElement();
  });

  test.each(['success', 'notice'])('a %s message is announced', (kind) => {
    render(<StatusMessage kind={kind}>Profile saved.</StatusMessage>);
    expect(screen.getByRole('status')).toHaveTextContent('Profile saved.');
  });

  test('an error is announced and can be retried', async () => {
    const retry = vi.fn();
    render(
      <StatusMessage kind="error" onRetry={retry}>
        Could not reach Auxi.
      </StatusMessage>,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Could not reach Auxi.');
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalledTimes(1);
  });

  test('an error that cannot be retried has no button', () => {
    render(<StatusMessage kind="error">Something went wrong.</StatusMessage>);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  test('an empty state is plain text, not an announcement', () => {
    render(<StatusMessage kind="empty">No decks yet</StatusMessage>);
    expect(screen.getByText('No decks yet')).toBeInTheDocument();
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
