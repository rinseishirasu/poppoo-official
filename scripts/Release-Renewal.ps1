param(
 [Parameter(Mandatory=$true)][ValidatePattern('^[0-9a-f]{40}$')][string]$ApprovedCommit,
 [switch]$Apply,
 [switch]$Resume,
 [switch]$WritersPaused
)
$ErrorActionPreference='Stop'
if($Apply -and $Resume){throw 'Choose either -Apply or -Resume.'}
if(($Apply -or $Resume) -and -not $WritersPaused){throw 'Stop other CMS/admin/GitHub writers first, then explicitly pass -WritersPaused.'}
$oldCF=$env:CLOUDFLARE_API_TOKEN; $oldGH=$env:GH_TOKEN; $oldAccount=$env:CLOUDFLARE_ACCOUNT_ID
$root=Join-Path ([System.IO.Path]::GetTempPath()) ('poppoo-renewal-'+[guid]::NewGuid().ToString('N'))
try {
 foreach($cmd in @('git','node')) { if(-not (Get-Command $cmd -ErrorAction SilentlyContinue)){throw "$cmd is required"} }
 if(-not $env:CLOUDFLARE_ACCOUNT_ID){$env:CLOUDFLARE_ACCOUNT_ID=Read-Host 'Cloudflare Account ID'}
 if(-not $env:CLOUDFLARE_API_TOKEN){$secret=Read-Host 'Cloudflare API token (local only)' -AsSecureString;$env:CLOUDFLARE_API_TOKEN=[System.Net.NetworkCredential]::new('', $secret).Password}
 if(-not $env:GH_TOKEN -and -not $env:GITHUB_TOKEN){
   if(Get-Command gh -ErrorAction SilentlyContinue){$token=& gh auth token 2>$null;if($LASTEXITCODE -eq 0){$env:GH_TOKEN=($token -join '').Trim()}}
   if(-not $env:GH_TOKEN){$secret=Read-Host 'GitHub token (local only)' -AsSecureString;$env:GH_TOKEN=[System.Net.NetworkCredential]::new('', $secret).Password}
 }
 & git clone --quiet --no-checkout https://github.com/rinseishirasu/poppoo-official.git $root
 if($LASTEXITCODE -ne 0){throw 'Clone failed'}
 Push-Location $root
 try {
  & git checkout --quiet --detach $ApprovedCommit
  if($LASTEXITCODE -ne 0){throw 'Approved commit not found'}
  if($Resume){& node --experimental-sqlite scripts/release-renewal.mjs $ApprovedCommit --resume --writers-paused}
  elseif($Apply){& node --experimental-sqlite scripts/release-renewal.mjs $ApprovedCommit --apply --writers-paused}
  else {& node --experimental-sqlite scripts/release-renewal.mjs $ApprovedCommit --plan}
  if($LASTEXITCODE -ne 0){throw 'Release stopped. Do not rerun after writes; review the local journal.'}
 } finally {Pop-Location}
} finally {
 $env:CLOUDFLARE_API_TOKEN=$oldCF;$env:GH_TOKEN=$oldGH;$env:CLOUDFLARE_ACCOUNT_ID=$oldAccount
 if(Test-Path -LiteralPath $root){Remove-Item -LiteralPath $root -Recurse -Force}
}
