export type Project = {
  id: number
  owner_id: number
  name: string
  slug: string
  runtime: string
  description: string | null
  start_command: string | null
  build_command: string | null
  entry_file: string | null
  working_dir: string
  port: number | null
  auto_restart: boolean
  status: string
  pid: number | null
  last_exit_code: number | null
  last_started_at: string | null
  last_stopped_at: string | null
  public_slug: string | null
  custom_domain: string | null
  deploy_status: string
  last_deploy_at: string | null
  max_ram_mb: number
  max_cpu_percent: number
  max_disk_mb: number
  created_at: string | null
  updated_at: string | null
}

export type FileItem = {
  name: string
  path: string
  is_dir: boolean
  size: number
  modified: number | null
}

export type EnvVar = {
  id: number
  project_id: number
  key: string
  value: string
  is_secret: boolean
  created_at: string | null
}
