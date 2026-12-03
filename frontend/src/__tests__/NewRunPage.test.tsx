import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { NewRunPage } from '../pages/NewRunPage';
import { PLATFORMS } from '../types';

vi.mock('../api', () => ({
  api: {
    createRun: vi.fn().mockResolvedValue({
      id: 'run-1',
      status: 'pending',
      source: 'n8n',
      destination: 'Make',
    }),
  },
}));

function renderPage() {
  return render(
    <MemoryRouter>
      <NewRunPage />
    </MemoryRouter>
  );
}

describe('NewRunPage — platform buttons', () => {
  it('renders all 11 platforms in the source section', () => {
    renderPage();
    PLATFORMS.forEach(p => {
      const buttons = screen.getAllByText(p);
      expect(buttons.length).toBeGreaterThanOrEqual(2); // source + destination
    });
  });

  it('renders "Source Platform" and "Destination Platform" labels', () => {
    renderPage();
    expect(screen.getByText('Source Platform')).toBeInTheDocument();
    expect(screen.getByText('Destination Platform')).toBeInTheDocument();
  });
});

describe('NewRunPage — form validation', () => {
  beforeEach(() => {
    renderPage();
  });

  it('shows error when submitting without a destination', async () => {
    fireEvent.click(screen.getByRole('button', { name: /generate playbook/i }));
    await waitFor(() => {
      expect(screen.getByText(/select a destination platform/i)).toBeInTheDocument();
    });
  });

  it('shows error when source and destination are the same', async () => {
    // Click n8n in source (first occurrence) and destination (second occurrence)
    const n8nButtons = screen.getAllByText('n8n');
    fireEvent.click(n8nButtons[0]); // source
    fireEvent.click(n8nButtons[1]); // destination

    fireEvent.click(screen.getByRole('button', { name: /generate playbook/i }));
    await waitFor(() => {
      expect(screen.getByText(/source and destination cannot be the same/i)).toBeInTheDocument();
    });
  });

  it('shows error for code-to-code selection', async () => {
    const pythonButtons = screen.getAllByText('Python');
    const jsButtons = screen.getAllByText('JavaScript');
    fireEvent.click(pythonButtons[0]); // source: Python
    fireEvent.click(jsButtons[1]);     // destination: JavaScript

    fireEvent.click(screen.getByRole('button', { name: /generate playbook/i }));
    await waitFor(() => {
      expect(screen.getByText(/cannot both be programming languages/i)).toBeInTheDocument();
    });
  });

  it('shows error when no content provided', async () => {
    // Select valid source + destination
    const n8nButtons = screen.getAllByText('n8n');
    const makeButtons = screen.getAllByText('Make');
    fireEvent.click(n8nButtons[0]); // source: n8n
    fireEvent.click(makeButtons[1]); // destination: Make

    fireEvent.click(screen.getByRole('button', { name: /generate playbook/i }));
    await waitFor(() => {
      expect(screen.getByText(/provide a description or upload/i)).toBeInTheDocument();
    });
  });
});

describe('NewRunPage — platform selection', () => {
  it('deselects a platform when clicked again', () => {
    renderPage();
    const n8nButtons = screen.getAllByText('n8n');
    fireEvent.click(n8nButtons[0]); // select source n8n
    fireEvent.click(n8nButtons[0]); // deselect
    // After deselection, the "→ n8n" indicator should not appear
    expect(screen.queryByText('→ n8n')).not.toBeInTheDocument();
  });

  it('shows selected platform indicator after selection', () => {
    renderPage();
    const makeButtons = screen.getAllByText('Make');
    fireEvent.click(makeButtons[1]); // select destination Make
    expect(screen.getByText('→ Make')).toBeInTheDocument();
  });
});

describe('NewRunPage — file input', () => {
  it('accepts code file extensions', () => {
    renderPage();
    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    expect(fileInput).not.toBeNull();
    const accept = fileInput?.accept ?? '';
    expect(accept).toContain('.py');
    expect(accept).toContain('.js');
    expect(accept).toContain('.ts');
    expect(accept).toContain('.json');
  });
});
