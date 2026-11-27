import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ProfileForm } from '../src/features/profiles/ProfileForm';
import type { ProfileResponse } from '../src/api/client';

describe('ProfileForm overrides, ad-hoc test, and secret preservation', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('displays CLI/Env override badges, tests ad-hoc reusing stored secret, and omits blank secret on PUT', async () => {
    const user = userEvent.setup();
    const existing: ProfileResponse = {
      id: 'prod-s3',
      name: 'Production Media',
      is_default: true,
      endpoint_url: 'http://127.0.0.1:9000',
      region: 'us-east-1',
      anonymous: false,
      access_key_id: 'AKIATESTEXAMPLE',
      access_key_id_masked: 'AKIA••••MPLE',
      has_secret_access_key: true,
      has_session_token: false,
      force_path_style: true,
      request_checksum_calculation: 'when_required',
      response_checksum_validation: 'when_required',
      ca_bundle_path: null,
      allow_insecure_tls: false,
      root_prefix: 'photos/',
      default_bucket: 'media',
      connect_timeout_secs: 5,
      read_timeout_secs: 30,
      max_retries: 3,
      presign_ttl_secs: 900,
      source: 'config_file',
      writable: true,
      overridden_fields: {
        endpoint_url: 'env',
        region: 'cli',
        root_prefix: 'dotenv',
      },
    };

    const requests: Array<{ url: string; method: string; body: Record<string, unknown> }> = [];
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = input instanceof Request ? input.url : String(input);
      const method = (input instanceof Request ? input.method : init?.method) ?? 'GET';
      const rawBody =
        input instanceof Request ? await input.clone().text() : String(init?.body ?? '{}');
      const parsedBody = rawBody ? (JSON.parse(rawBody) as Record<string, unknown>) : {};
      requests.push({ url, method, body: parsedBody });

      if (url.endsWith('/api/v1/profiles/test-adhoc')) {
        return new Response(
          JSON.stringify({
            ok: true,
            latency_ms: 14,
            probe_operation: 'ListBuckets',
            bucket_count: 3,
            resolved_endpoint: 'http://127.0.0.1:9000',
            path_style: true,
            checksum_mode: 'when_required',
            warnings: [],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }

      if (url.endsWith('/api/v1/profiles/prod-s3') && method === 'PUT') {
        return new Response(JSON.stringify({ ...existing, name: 'Production Updated' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      return new Response('{}', { status: 404 });
    });

    const onSaved = vi.fn();
    render(
      <ProfileForm
        initialProfile={existing}
        onSaved={onSaved}
        onCancel={vi.fn()}
      />,
    );

    // Override badges render for CLI and ENV on core fields, plus .env inside Advanced
    expect(screen.getByText('ENV')).toBeInTheDocument();
    expect(screen.getByText('CLI')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /S3 Compatibility/i }));
    expect(screen.getByText('.env')).toBeInTheDocument();

    // Test Connection passes reuse_secret_from_profile_id cleanly
    await user.click(screen.getByRole('button', { name: /Test Connection/i }));
    await waitFor(() => {
      expect(screen.getByText(/Connection Verified · 14 ms/i)).toBeInTheDocument();
    });
    expect(requests[0].url).toContain('/api/v1/profiles/test-adhoc');
    expect(requests[0].body.reuse_secret_from_profile_id).toBe('prod-s3');
    expect(requests[0].body.secret_access_key).toBeUndefined();

    // Edit profile name leaving secret blank -> PUT omits secret_access_key completely
    const nameInput = screen.getByLabelText(/Profile Name/i);
    await user.clear(nameInput);
    await user.type(nameInput, 'Production Updated');
    await user.click(screen.getByRole('button', { name: /Save Changes/i }));

    await waitFor(() => {
      expect(onSaved).toHaveBeenCalledTimes(1);
    });
    const putReq = requests.find((r) => r.method === 'PUT');
    expect(putReq).toBeDefined();
    expect(putReq?.body.name).toBe('Production Updated');
    expect('secret_access_key' in (putReq?.body ?? {})).toBe(false);
    expect(fetchSpy).toHaveBeenCalled();
  });
});
