import { useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Loader2,
  PlugZap,
  Save,
  ShieldAlert,
} from 'lucide-react';
import {
  apiClient,
  toApiError,
  unwrapApiResult,
  type AdhocTestProfileRequest,
  type ChecksumMode,
  type ConfigSource,
  type CreateProfileRequest,
  type ProfileResponse,
  type ProfileTestResult,
  type UpdateProfileRequest,
} from '../../api/client';

interface ProfileFormProps {
  initialProfile?: ProfileResponse;
  onSaved: (profile: ProfileResponse) => void;
  onCancel: () => void;
}

const SOURCE_LABELS: Record<ConfigSource, string> = {
  cli: 'CLI',
  env: 'ENV',
  dotenv: '.env',
  config_file: 'Config File',
  default: 'Default',
};

function OverrideBadge({
  field,
  overriddenFields,
}: {
  field: string;
  overriddenFields?: Record<string, ConfigSource>;
}) {
  const src = overriddenFields?.[field];
  if (!src || src === 'config_file' || src === 'default') return null;
  const label = SOURCE_LABELS[src] ?? src;
  return (
    <span
      className="ml-1.5 inline-flex items-center rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-800 dark:bg-amber-950/70 dark:text-amber-300"
      title={`Runtime override active from ${label}; saving updates config.toml without overwriting ${label}.`}
    >
      {label}
    </span>
  );
}

const PROVIDER_PRESETS = [
  {
    id: 'aws',
    label: 'AWS S3',
    endpoint: '',
    region: 'us-east-1',
    forcePathStyle: false,
  },
  {
    id: 'minio',
    label: 'MinIO Local',
    endpoint: 'http://127.0.0.1:9000',
    region: 'us-east-1',
    forcePathStyle: true,
  },
  {
    id: 'r2',
    label: 'Cloudflare R2',
    endpoint: 'https://<account-id>.r2.cloudflarestorage.com',
    region: 'auto',
    forcePathStyle: true,
  },
  {
    id: 'custom',
    label: 'Custom S3',
    endpoint: 'https://s3.example.com',
    region: 'us-east-1',
    forcePathStyle: true,
  },
];

export function ProfileForm({ initialProfile, onSaved, onCancel }: ProfileFormProps) {
  const isEditing = Boolean(initialProfile);
  const overridden = initialProfile?.overridden_fields;

  const [name, setName] = useState(initialProfile?.name ?? '');
  const [endpointUrl, setEndpointUrl] = useState(initialProfile?.endpoint_url ?? '');
  const [region, setRegion] = useState(initialProfile?.region ?? 'us-east-1');
  const [anonymous, setAnonymous] = useState(initialProfile?.anonymous ?? false);
  const [accessKeyId, setAccessKeyId] = useState(initialProfile?.access_key_id ?? '');
  const [secretAccessKey, setSecretAccessKey] = useState('');
  const [sessionToken, setSessionToken] = useState('');
  const [setAsDefault, setSetAsDefault] = useState(initialProfile?.is_default ?? false);

  const [showAdvanced, setShowAdvanced] = useState(false);
  const [forcePathStyle, setForcePathStyle] = useState(
    initialProfile?.force_path_style ?? true,
  );
  const [reqChecksum, setReqChecksum] = useState<ChecksumMode>(
    initialProfile?.request_checksum_calculation ?? 'when_required',
  );
  const [resChecksum, setResChecksum] = useState<ChecksumMode>(
    initialProfile?.response_checksum_validation ?? 'when_required',
  );
  const [caBundlePath, setCaBundlePath] = useState(initialProfile?.ca_bundle_path ?? '');
  const [allowInsecureTls, setAllowInsecureTls] = useState(
    initialProfile?.allow_insecure_tls ?? false,
  );
  const [rootPrefix, setRootPrefix] = useState(initialProfile?.root_prefix ?? '');
  const [defaultBucket, setDefaultBucket] = useState(initialProfile?.default_bucket ?? '');
  const [connectTimeout, setConnectTimeout] = useState(
    initialProfile?.connect_timeout_secs ?? 5,
  );
  const [readTimeout, setReadTimeout] = useState(initialProfile?.read_timeout_secs ?? 30);
  const [maxRetries, setMaxRetries] = useState(initialProfile?.max_retries ?? 3);
  const [presignTtl, setPresignTtl] = useState(initialProfile?.presign_ttl_secs ?? 900);

  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testResult, setTestResult] = useState<ProfileTestResult | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const applyPreset = (presetId: string) => {
    const preset = PROVIDER_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setEndpointUrl(preset.endpoint);
    setRegion(preset.region);
    setForcePathStyle(preset.forcePathStyle);
  };

  const buildAdhocPayload = (): AdhocTestProfileRequest => ({
    reuse_secret_from_profile_id:
      isEditing && secretAccessKey.trim() === '' ? initialProfile?.id : undefined,
    endpoint_url: endpointUrl.trim() || undefined,
    region: region.trim() || 'us-east-1',
    anonymous,
    access_key_id: anonymous ? undefined : accessKeyId.trim() || undefined,
    secret_access_key: anonymous ? undefined : secretAccessKey.trim() || undefined,
    session_token: anonymous ? undefined : sessionToken.trim() || undefined,
    force_path_style: forcePathStyle,
    request_checksum_calculation: reqChecksum,
    response_checksum_validation: resChecksum,
    ca_bundle_path: caBundlePath.trim() || undefined,
    allow_insecure_tls: allowInsecureTls,
    root_prefix: rootPrefix.trim() || undefined,
    default_bucket: defaultBucket.trim() || undefined,
    connect_timeout_secs: Number(connectTimeout) || 5,
    read_timeout_secs: Number(readTimeout) || 30,
    max_retries: Number(maxRetries) || 0,
    presign_ttl_secs: Number(presignTtl) || 900,
  });

  const handleTestConnection = async () => {
    setFormError(null);
    setTesting(true);
    try {
      const res = await apiClient.POST('/api/v1/profiles/test-adhoc', {
        body: buildAdhocPayload(),
      });
      const result = unwrapApiResult(res, 'Connection test failed');
      setTestResult(result);
    } catch (err) {
      setTestResult(null);
      setFormError(toApiError(err, 'Connection test failed').message);
    } finally {
      setTesting(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!name.trim()) {
      setFormError('Profile name is required.');
      return;
    }

    setSaving(true);
    try {
      if (isEditing && initialProfile) {
        const updateBody: UpdateProfileRequest = {
          name: name.trim(),
          endpoint_url: endpointUrl.trim() || null,
          region: region.trim() || 'us-east-1',
          anonymous,
          access_key_id: anonymous ? null : accessKeyId.trim() || null,
          ...(anonymous
            ? {}
            : secretAccessKey.trim().length > 0
              ? { secret_access_key: secretAccessKey }
              : {}),
          ...(anonymous
            ? {}
            : sessionToken.trim().length > 0
              ? { session_token: sessionToken }
              : {}),
          force_path_style: forcePathStyle,
          request_checksum_calculation: reqChecksum,
          response_checksum_validation: resChecksum,
          ca_bundle_path: caBundlePath.trim() || null,
          allow_insecure_tls: allowInsecureTls,
          root_prefix: rootPrefix.trim() || null,
          default_bucket: defaultBucket.trim() || null,
          connect_timeout_secs: Number(connectTimeout) || 5,
          read_timeout_secs: Number(readTimeout) || 30,
          max_retries: Number(maxRetries) || 0,
          presign_ttl_secs: Number(presignTtl) || 900,
          set_as_default: setAsDefault,
        };
        const res = await apiClient.PUT('/api/v1/profiles/{profile_id}', {
          params: { path: { profile_id: initialProfile.id } },
          body: updateBody,
        });
        const saved = unwrapApiResult(res, 'Failed to update profile');
        onSaved(saved);
      } else {
        const createBody: CreateProfileRequest = {
          name: name.trim(),
          endpoint_url: endpointUrl.trim() || null,
          region: region.trim() || 'us-east-1',
          anonymous,
          access_key_id: anonymous ? null : accessKeyId.trim() || null,
          secret_access_key: anonymous ? null : secretAccessKey.trim() || null,
          session_token: anonymous ? null : sessionToken.trim() || null,
          force_path_style: forcePathStyle,
          request_checksum_calculation: reqChecksum,
          response_checksum_validation: resChecksum,
          ca_bundle_path: caBundlePath.trim() || null,
          allow_insecure_tls: allowInsecureTls,
          root_prefix: rootPrefix.trim() || null,
          default_bucket: defaultBucket.trim() || null,
          connect_timeout_secs: Number(connectTimeout) || 5,
          read_timeout_secs: Number(readTimeout) || 30,
          max_retries: Number(maxRetries) || 0,
          presign_ttl_secs: Number(presignTtl) || 900,
          set_as_default: setAsDefault,
        };
        const res = await apiClient.POST('/api/v1/profiles', {
          body: createBody,
        });
        const saved = unwrapApiResult(res, 'Failed to create profile');
        onSaved(saved);
      }
    } catch (err) {
      setFormError(toApiError(err, 'Failed to save profile').message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4 text-sm">
      {!isEditing && (
        <div>
          <span className="block text-xs font-medium text-slate-600 dark:text-slate-400">
            Quick Provider Presets
          </span>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {PROVIDER_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => applyPreset(preset.id)}
                className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {initialProfile && !initialProfile.writable && (
        <div className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            This profile originates from a CLI/Env runtime override (`runtime_override`) and
            cannot be persisted or deleted on disk.
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label
            htmlFor="profile-name"
            className="block text-xs font-medium text-slate-700 dark:text-slate-300"
          >
            Profile Name
            <OverrideBadge field="profile_name" overriddenFields={overridden} />
          </label>
          <input
            id="profile-name"
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Production Media Bucket"
            className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
        </div>

        <div className="sm:col-span-2">
          <label
            htmlFor="profile-endpoint"
            className="block text-xs font-medium text-slate-700 dark:text-slate-300"
          >
            Endpoint URL (leave blank for standard AWS S3)
            <OverrideBadge field="endpoint_url" overriddenFields={overridden} />
          </label>
          <input
            id="profile-endpoint"
            type="url"
            value={endpointUrl}
            onChange={(e) => setEndpointUrl(e.target.value)}
            placeholder="http://127.0.0.1:9000"
            className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
        </div>

        <div>
          <label
            htmlFor="profile-region"
            className="block text-xs font-medium text-slate-700 dark:text-slate-300"
          >
            Region
            <OverrideBadge field="region" overriddenFields={overridden} />
          </label>
          <input
            id="profile-region"
            type="text"
            value={region}
            onChange={(e) => setRegion(e.target.value)}
            placeholder="us-east-1"
            className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
        </div>

        <div>
          <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">
            Access Mode
            <OverrideBadge field="anonymous" overriddenFields={overridden} />
          </span>
          <div className="mt-1 grid grid-cols-2 rounded-lg border border-slate-200 p-0.5 dark:border-slate-700">
            <button
              type="button"
              onClick={() => setAnonymous(false)}
              className={`rounded-md py-1.5 text-xs font-medium transition-colors ${
                !anonymous
                  ? 'bg-sky-600 text-white'
                  : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              Credentials
            </button>
            <button
              type="button"
              onClick={() => setAnonymous(true)}
              className={`rounded-md py-1.5 text-xs font-medium transition-colors ${
                anonymous
                  ? 'bg-sky-600 text-white'
                  : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              Anonymous Public
            </button>
          </div>
        </div>

        {!anonymous && (
          <>
            <div>
              <label
                htmlFor="profile-access-key"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Access Key ID
                <OverrideBadge field="access_key_id" overriddenFields={overridden} />
              </label>
              <input
                id="profile-access-key"
                type="text"
                value={accessKeyId}
                onChange={(e) => setAccessKeyId(e.target.value)}
                placeholder="AKIAIOSFODNN7EXAMPLE"
                autoComplete="off"
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            <div>
              <label
                htmlFor="profile-secret-key"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Secret Access Key
                <OverrideBadge field="secret_access_key" overriddenFields={overridden} />
              </label>
              <input
                id="profile-secret-key"
                type="password"
                value={secretAccessKey}
                onChange={(e) => setSecretAccessKey(e.target.value)}
                placeholder={
                  isEditing && initialProfile?.has_secret_access_key
                    ? '•••••••• (unchanged — leave blank to keep)'
                    : 'Enter secret access key'
                }
                autoComplete="new-password"
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="profile-session-token"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                STS Session Token (optional)
                <OverrideBadge field="session_token" overriddenFields={overridden} />
              </label>
              <input
                id="profile-session-token"
                type="password"
                value={sessionToken}
                onChange={(e) => setSessionToken(e.target.value)}
                placeholder={
                  isEditing && initialProfile?.has_session_token
                    ? '•••••••• (unchanged — leave blank to keep)'
                    : 'Optional temporary AWS STS token'
                }
                autoComplete="new-password"
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
          </>
        )}
      </div>

      {/* Collapsible S3 Compatibility & Network */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800">
        <button
          type="button"
          onClick={() => setShowAdvanced((v) => !v)}
          className="flex w-full items-center justify-between px-3.5 py-2.5 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800/50"
        >
          <span>S3 Compatibility, Scope & Network Tuning</span>
          {showAdvanced ? (
            <ChevronDown className="h-4 w-4 text-slate-400" />
          ) : (
            <ChevronRight className="h-4 w-4 text-slate-400" />
          )}
        </button>

        {showAdvanced && (
          <div className="grid grid-cols-1 gap-3 border-t border-slate-200 p-3.5 sm:grid-cols-2 dark:border-slate-800">
            <label className="flex items-center gap-2 text-xs text-slate-700 sm:col-span-2 dark:text-slate-300">
              <input
                type="checkbox"
                checked={forcePathStyle}
                onChange={(e) => setForcePathStyle(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-sky-600 focus:ring-sky-500"
              />
              <span>
                Force Path-Style (`endpoint/bucket/key`)
                <OverrideBadge field="force_path_style" overriddenFields={overridden} />
              </span>
            </label>

            <div>
              <label
                htmlFor="req-checksum"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Request Checksum
              </label>
              <select
                id="req-checksum"
                value={reqChecksum}
                onChange={(e) => setReqChecksum(e.target.value as ChecksumMode)}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
              >
                <option value="when_required">when_required (R2/MinIO safe)</option>
                <option value="when_supported">when_supported</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="res-checksum"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Response Checksum Validation
              </label>
              <select
                id="res-checksum"
                value={resChecksum}
                onChange={(e) => setResChecksum(e.target.value as ChecksumMode)}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
              >
                <option value="when_required">when_required</option>
                <option value="when_supported">when_supported</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="root-prefix"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Root Prefix Jail
                <OverrideBadge field="root_prefix" overriddenFields={overridden} />
              </label>
              <input
                id="root-prefix"
                type="text"
                value={rootPrefix}
                onChange={(e) => setRootPrefix(e.target.value)}
                placeholder="photos/"
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
              />
            </div>

            <div>
              <label
                htmlFor="default-bucket"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Default Bucket
                <OverrideBadge field="default_bucket" overriddenFields={overridden} />
              </label>
              <input
                id="default-bucket"
                type="text"
                value={defaultBucket}
                onChange={(e) => setDefaultBucket(e.target.value)}
                placeholder="my-media-bucket"
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
              />
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="ca-bundle-path"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Custom CA Bundle Path
              </label>
              <input
                id="ca-bundle-path"
                type="text"
                value={caBundlePath}
                onChange={(e) => setCaBundlePath(e.target.value)}
                placeholder="/etc/ssl/certs/custom-ca.pem"
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
              />
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-700 sm:col-span-2 dark:text-slate-300">
              <input
                type="checkbox"
                checked={allowInsecureTls}
                onChange={(e) => setAllowInsecureTls(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-rose-600 focus:ring-rose-500"
              />
              <span>Allow Insecure TLS (Self-Signed Certificates)</span>
            </label>

            {allowInsecureTls && (
              <div className="flex items-start gap-2 rounded-lg border border-rose-300 bg-rose-50 p-2.5 text-xs text-rose-800 sm:col-span-2 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  TLS certificate hostname & trust verification is disabled for this profile. Use
                  Custom CA Bundle whenever possible.
                </span>
              </div>
            )}

            <div>
              <label
                htmlFor="connect-timeout"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Connect Timeout (s)
              </label>
              <input
                id="connect-timeout"
                type="number"
                min={1}
                value={connectTimeout}
                onChange={(e) => setConnectTimeout(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
              />
            </div>

            <div>
              <label
                htmlFor="read-timeout"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Read Timeout (s)
              </label>
              <input
                id="read-timeout"
                type="number"
                min={1}
                value={readTimeout}
                onChange={(e) => setReadTimeout(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
              />
            </div>

            <div>
              <label
                htmlFor="max-retries"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Max Retries
              </label>
              <input
                id="max-retries"
                type="number"
                min={0}
                max={20}
                value={maxRetries}
                onChange={(e) => setMaxRetries(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
              />
            </div>

            <div>
              <label
                htmlFor="presign-ttl"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Presign TTL (s)
              </label>
              <input
                id="presign-ttl"
                type="number"
                min={1}
                max={604800}
                value={presignTtl}
                onChange={(e) => setPresignTtl(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
          </div>
        )}
      </div>

      <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
        <input
          type="checkbox"
          checked={setAsDefault}
          onChange={(e) => setSetAsDefault(e.target.checked)}
          className="h-4 w-4 rounded border-slate-300 text-sky-600 focus:ring-sky-500"
        />
        <span>Set as default profile</span>
      </label>

      {formError && (
        <div
          role="alert"
          className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-800 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-200"
        >
          {formError}
        </div>
      )}

      {testResult && (
        <div
          className={`rounded-lg border p-3 text-xs ${
            testResult.ok
              ? 'border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200'
              : 'border-rose-300 bg-rose-50 text-rose-900 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200'
          }`}
        >
          <div className="flex items-center gap-2 font-semibold">
            {testResult.ok ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <AlertTriangle className="h-4 w-4 text-rose-600 dark:text-rose-400" />
            )}
            <span>
              {testResult.ok ? 'Connection Verified' : 'Connection Failed'} · {testResult.latency_ms} ms
              ({testResult.probe_operation})
            </span>
          </div>
          <div className="mt-1 space-y-0.5 text-[11px] opacity-90">
            <div>
              Endpoint: <span className="font-mono">{testResult.resolved_endpoint ?? 'AWS S3'}</span> ·{' '}
              {testResult.path_style ? 'Path-Style' : 'Virtual-Hosted'}
            </div>
            {testResult.bucket_count !== null && testResult.bucket_count !== undefined && (
              <div>Buckets discovered: {testResult.bucket_count}</div>
            )}
            {testResult.error_message && <div>Error: {testResult.error_message}</div>}
            {testResult.warnings && testResult.warnings.length > 0 && (
              <ul className="list-disc pl-4">
                {testResult.warnings.map((w, idx) => (
                  <li key={idx}>{w}</li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
        <button
          type="button"
          onClick={handleTestConnection}
          disabled={testing || saving}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
        >
          {testing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <PlugZap className="h-3.5 w-3.5" />}
          Test Connection
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving || Boolean(initialProfile && !initialProfile.writable)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-700 disabled:opacity-50"
          >
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            {isEditing ? 'Save Changes' : 'Create Profile'}
          </button>
        </div>
      </div>
    </form>
  );
}
