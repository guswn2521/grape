#requires -Version 5.1
using namespace System.Security.Cryptography
using namespace System.Security.Cryptography.X509Certificates
using namespace System.Security.AccessControl
using namespace System.Security.Principal

$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
Set-Location -LiteralPath (Split-Path -Parent $PSScriptRoot)
$node = Join-Path (Get-Location) 'runtime\node.exe'
if (-not (Test-Path -LiteralPath $node -PathType Leaf)) {
    $node = (Get-Command node.exe -CommandType Application -ErrorAction Stop | Select-Object -First 1).Source
}
$version = [version](& $node -p 'process.versions.node')
if ($version -lt [version]'22.13.0') { throw 'Node.js 22.13 이상이 필요합니다.' }
foreach ($file in 'out\index.html','out\sw.js','lan\server.mjs','src\lib\scheduler.ts') {
    if (-not (Test-Path -LiteralPath $file -PathType Leaf)) {
        throw "패키지에서 $file 파일을 찾지 못했습니다. 압축 파일 전체를 풀고 다시 실행하세요."
    }
}

function Get-OneGrapeAddress {
    # Explicitly opt into one private Windows network. Never bind to all interfaces.
    $available = @(foreach ($network in Get-NetConnectionProfile) {
        if ($network.NetworkCategory -ne 'Private') { continue }
        foreach ($address in Get-NetIPAddress -AddressFamily IPv4 -InterfaceIndex $network.InterfaceIndex -ErrorAction SilentlyContinue) {
            if ($address.AddressState -eq 'Preferred' -and $address.IPAddress -match '^(10\.|192\.168\.|172\.(1[6-9]|2[0-9]|3[01])\.)') {
                $address
            }
        }
    })
    if ($available.Count -eq 0) {
        throw '개인 네트워크의 IPv4 주소가 없습니다. 신뢰하는 집 공유기에 연결하고 Windows 네트워크 프로필을 확인하세요.'
    }
    if ($available.Count -eq 1) { return $available[0].IPAddress }
    Write-Host '아이폰과 같은 집 공유기에 연결된 주소를 선택하세요.'
    for ($i = 0; $i -lt $available.Count; $i++) {
        Write-Host ("{0}. {1}  {2}" -f ($i + 1), $available[$i].InterfaceAlias, $available[$i].IPAddress)
    }
    $selection = [int](Read-Host '번호')
    if ($selection -lt 1 -or $selection -gt $available.Count) { throw '선택한 번호가 없습니다.' }
    return $available[$selection - 1].IPAddress
}

function Initialize-OneGrapeFolder([string]$Path) {
    $user = [WindowsIdentity]::GetCurrent().User
    if (Test-Path -LiteralPath $Path) {
        $folder = Get-Item -LiteralPath $Path -Force
        if (-not $folder.PSIsContainer -or ($folder.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
            throw "일반 데이터 폴더가 필요합니다. $Path"
        }
        $existing = $folder.GetAccessControl()
        if ($existing.GetOwner([SecurityIdentifier]).Value -ne $user.Value) {
            throw "현재 사용자가 소유한 데이터 폴더가 필요합니다. $Path"
        }
        return
    }
    $rights = [DirectorySecurity]::new()
    $rights.SetOwner($user)
    $rights.SetAccessRuleProtection($true, $false)
    $rights.AddAccessRule([FileSystemAccessRule]::new($user, 'FullControl', 'ContainerInherit, ObjectInherit', 'None', 'Allow'))
    [void][IO.Directory]::CreateDirectory($Path, $rights)
}

function New-OneGrapeCertificates([string]$Address, [string]$Destination) {
    $caKey = [RSACng]::new(3072)
    $serverKey = [RSACng]::new(2048)
    $rng = [RandomNumberGenerator]::Create()
    $root = $leaf = $withKey = $null
    try {
        $now = [DateTimeOffset]::UtcNow
        $hash = [HashAlgorithmName]::SHA256
        $padding = [RSASignaturePadding]::Pkcs1
        $id = [Guid]::NewGuid().ToString('N').Substring(0, 8)
        $ca = [CertificateRequest]::new("CN=OneGrape $Address $id", $caKey, $hash, $padding)
        [void]$ca.CertificateExtensions.Add([X509BasicConstraintsExtension]::new($true, $true, 0, $true))
        [void]$ca.CertificateExtensions.Add([X509KeyUsageExtension]::new([X509KeyUsageFlags]'KeyCertSign, CrlSign', $true))
        [void]$ca.CertificateExtensions.Add([X509SubjectKeyIdentifierExtension]::new($ca.PublicKey, $false))
        $root = $ca.CreateSelfSigned($now.AddMinutes(-10), $now.AddDays(366))

        $req = [CertificateRequest]::new("CN=$Address", $serverKey, $hash, $padding)
        [void]$req.CertificateExtensions.Add([X509BasicConstraintsExtension]::new($false, $false, 0, $true))
        [void]$req.CertificateExtensions.Add([X509KeyUsageExtension]::new([X509KeyUsageFlags]'DigitalSignature, KeyEncipherment', $true))
        $eku = [OidCollection]::new()
        [void]$eku.Add([Oid]::new('1.3.6.1.5.5.7.3.1'))
        [void]$req.CertificateExtensions.Add([X509EnhancedKeyUsageExtension]::new($eku, $false))
        $san = [SubjectAlternativeNameBuilder]::new()
        $san.AddIpAddress([Net.IPAddress]::Parse($Address))
        [void]$req.CertificateExtensions.Add($san.Build())
        $serial = [byte[]]::new(16)
        $rng.GetBytes($serial)
        $leaf = $req.Create($root, $now.AddMinutes(-5), $now.AddDays(365), $serial)
        $withKey = [RSACertificateExtensions]::CopyWithPrivateKey($leaf, $serverKey)
        $random = [byte[]]::new(32)
        $rng.GetBytes($random)
        $password = [Convert]::ToBase64String($random)
        # Export only the public CA and the end-entity server credentials.
        [IO.File]::WriteAllBytes((Join-Path $Destination 'ca.cer'), $root.RawData)
        [IO.File]::WriteAllBytes((Join-Path $Destination 'server.pfx'), $withKey.Export([X509ContentType]::Pfx, $password))
        [IO.File]::WriteAllText((Join-Path $Destination 'server-password.txt'), $password, [Text.Encoding]::ASCII)
    } finally {
        foreach ($resource in $withKey, $leaf, $root, $caKey, $serverKey, $rng) {
            if ($null -ne $resource) { $resource.Dispose() }
        }
    }
}

$ip = Get-OneGrapeAddress
$data = Join-Path $env:LOCALAPPDATA 'OneGrape'
Initialize-OneGrapeFolder $data
# Keep concurrent launches from replacing a running server's certificates.
try {
    $lock = [IO.File]::Open((Join-Path $data 'server.lock'), 'OpenOrCreate', 'ReadWrite', 'None')
} catch {
    throw '이미 실행 중이거나 기록 폴더에 쓸 수 없습니다. 다른 실행 창과 폴더 권한을 확인하세요.'
}
$names = 'ca.cer','server.pfx','server-password.txt'
$present = @($names | Where-Object { Test-Path -LiteralPath (Join-Path $data $_) })
$issue = $present.Count -ne $names.Count
if (-not $issue) {
    $password = [IO.File]::ReadAllText((Join-Path $data 'server-password.txt'))
    $cert = [X509Certificate2]::new((Join-Path $data 'server.pfx'), $password, [X509KeyStorageFlags]::EphemeralKeySet)
    try {
        $issue = ($cert.GetNameInfo([X509NameType]::SimpleName, $false) -ne $ip -or $cert.NotAfter -le (Get-Date))
        Write-Host ("기존 인증서 주소와 만료일  {0}  {1}" -f $cert.Subject, $cert.NotAfter)
    } finally {
        $cert.Dispose()
    }
}
if ($issue) {
    if ($present.Count) {
        Write-Warning "인증서가 만료됐거나 파일 또는 주소가 달라졌습니다. 지금 선택한 주소는 $ip 입니다."
        Write-Host '주소를 되돌릴 수 있다면 창을 닫고 이전 주소로 실행하세요. 재발급하면 아이폰에 새 인증서를 설치해야 합니다.'
        if ((Read-Host '재발급할 때만 YES 입력') -cne 'YES') { throw '기존 파일을 유지하고 시작을 취소했습니다.' }
    }
    $stage = Join-Path $data ('new-' + [Guid]::NewGuid().ToString('N'))
    [void][IO.Directory]::CreateDirectory($stage)
    New-OneGrapeCertificates $ip $stage
    # Validate Node can use the new PFX before moving existing certificates.
    & $node -e "const f=require('node:fs'),d=process.argv[1];require('node:tls').createSecureContext({pfx:f.readFileSync(d+'/server.pfx'),passphrase:f.readFileSync(d+'/server-password.txt','ascii')})" $stage
    if ($LASTEXITCODE -ne 0) { throw '새 인증서를 읽지 못했습니다. 기존 인증서와 기록은 유지했습니다.' }
    if ($present.Count) {
        $backup = Join-Path $data ('previous-' + [Guid]::NewGuid().ToString('N'))
        [void][IO.Directory]::CreateDirectory($backup)
        foreach ($name in $present) {
            [IO.File]::Move((Join-Path $data $name), (Join-Path $backup $name))
        }
        Write-Host "이전 인증서 백업 경로  $backup"
    }
    foreach ($name in $names) {
        [IO.File]::Move((Join-Path $stage $name), (Join-Path $data $name))
    }
    [IO.Directory]::Delete($stage)
}
$fingerprint = (Get-FileHash -LiteralPath (Join-Path $data 'ca.cer') -Algorithm SHA256).Hash
Write-Host "기록 폴더  $data"
Write-Host "아이폰 연결 주소  https://${ip}:47832/"
Write-Host '아이폰의 인증서 SHA-256 지문이 아래 번호와 모두 일치할 때만 신뢰하세요.'
Write-Host ($fingerprint -replace '(..)(?!$)', '$1 ')
Write-Host '동기화를 사용하려면 이 창을 열어 두세요. 종료할 때는 Ctrl+C를 누르세요.'
try {
    & $node --experimental-strip-types lan/server.mjs --ip $ip --data $data --open
    $code = $LASTEXITCODE
} finally {
    $lock.Dispose()
}
exit $code
