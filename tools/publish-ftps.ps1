param([string[]]$Files = @('index.html'), [switch]$Check)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
$root = Split-Path $PSScriptRoot -Parent
$user = 'if0_43810714'
$hostUrl = 'ftp://ftpupload.net:21/htdocs/'
$utf8 = New-Object System.Text.UTF8Encoding($false)

# Publish an explicit list only. Server settings and user uploads stay on the host.
function Get-PublishBytes([string]$name) {
    if ($name -cin @('sw.js','backend/teacher_profile.php','backend/public_teachers.php', 'backend/parent_attendance.php', 'backend/transcript_lookup.php','backend/admin_records.php','backend/admin_password.php','backend/notice_store.php','backend/notice_push.php',
        'backend/admin_notices.php','backend/portal_access.php','backend/portal_notices.php','backend/portal_auth.php','backend/portal_announcements.php')) {
        return ,[IO.File]::ReadAllBytes((Join-Path $root $name))
    }
    if ($name -cin @('admin.html','js/admin.js','js/messages.js')) {
        $encoded = & node.exe (Join-Path $PSScriptRoot 'production-client.cjs') $name
        if ($LASTEXITCODE -ne 0 -or !$encoded) { throw "Production build failed: $name" }
        return ,[Convert]::FromBase64String(($encoded -join ''))
    }
    if ($name -cnotmatch '^(?:[a-zA-Z0-9_ -]+\.html|css/[\w-]+\.css|js/[\w-]+\.js|images/[\w ().-]+\.(?:png|jpe?g|webp))$' -or
        $name -in @('admin.html','about.html','js/admin.js','js/site-demo.js','js/admin-demo.js')) {
        throw "Unsupported file: $name"
    }
    $path = Join-Path $root $name
    if ($name.EndsWith('.html')) {
        $html = [IO.File]::ReadAllText($path) -replace '<script[^>]+src="js/(?:admin|site)-demo\.js[^"]*"></script>', ''
        if ($html -match '(?:site|admin)-demo\.js') { throw 'Demo script detected' }
        return ,$utf8.GetBytes($html)
    }
    return ,[IO.File]::ReadAllBytes($path)
}
function Get-SchoolUrl([string]$name) {
    return $hostUrl + (($name.Split('/') | ForEach-Object {[Uri]::EscapeDataString($_)}) -join '/')
}

function Invoke-SchoolFtps($name,$localFile,[pscredential]$credential,[switch]$Upload,[string]$Promote,[switch]$TestConfig) {
    $mode = if ($TestConfig) { 'check' } elseif ($Upload) { 'send' } else { 'read' }
    $proc = New-Object Diagnostics.Process
    try {
        $start = $proc.StartInfo
        $start.FileName = (Get-Command python.exe -CommandType Application | Select-Object -First 1).Source
        $start.UseShellExecute = $false
        $start.CreateNoWindow = $true
        $start.RedirectStandardInput = $true
        $start.RedirectStandardError = $true
        $helper = Join-Path $PSScriptRoot 'school_ftps.py'
        $start.Arguments = '-I "' + $helper + '" ' + $mode + ' "' + $name + '" "' + $localFile + '" "' + $Promote + '"'
        $previousEncoding = [Console]::InputEncoding
        try {
            [Console]::InputEncoding = [Text.UTF8Encoding]::new($false)
            [void]$proc.Start()
        } finally { [Console]::InputEncoding = $previousEncoding }
        $proc.StandardInput.WriteLine($credential.GetNetworkCredential().Password)
        $proc.StandardInput.Close()
        $detail = $proc.StandardError.ReadToEnd().Trim()
        $proc.WaitForExit()
        if ($proc.ExitCode -eq 78) { return $false }
        if ($proc.ExitCode -ne 0) { throw "FTPS : $detail" }
        return $true
    } finally { $proc.Dispose() }
}
function Send-SchoolFile([string]$name,[byte[]]$bytes,[pscredential]$credential) {
    if (!$bytes.Length) { throw 'Fichier vide. Envoi annule.' }
    $stage = $name.Substring(0,$name.LastIndexOf('/')+1) + 'preview-' + [guid]::NewGuid().ToString('N') + [IO.Path]::GetExtension($name)
    $src = [IO.Path]::GetTempFileName()
    $dst = [IO.Path]::GetTempFileName()
    $phase = 'Lecture initiale'
    try {
        [IO.File]::WriteAllBytes($src,$bytes)
        $expected = (Get-FileHash -LiteralPath $src).Hash
        $exists = Invoke-SchoolFtps $name $dst $credential
        if ($exists -and (Get-FileHash -LiteralPath $dst).Hash -eq $expected) { return }
        $initial = if ($exists) { (Get-Item -LiteralPath $dst).Length } else { 0 }
        $phase = 'Envoi'
        $status.Text = "Envoi de $name ..."
        $form.Refresh()
        $failure = ''
        try { [void](Invoke-SchoolFtps $stage $src $credential -Upload) }
        catch { $failure = $_.Exception.Message }
        $phase = 'Controle apres envoi'
        $status.Text = "Verification de $name ..."
        $form.Refresh()
        for ($attempt = 1; $attempt -le 3; $attempt++) {
            if ($attempt -gt 1) { Start-Sleep -Seconds $attempt }
            $exists = Invoke-SchoolFtps $stage $dst $credential
            $verified = $exists -and (Get-FileHash -LiteralPath $dst).Hash -eq $expected
            if ($verified) { break }
        }
        if (!$verified) {
            if ($failure) { $phase = 'Envoi'; throw $failure }
            throw "Copie incomplete ($((Get-Item -LiteralPath $dst).Length)/$($bytes.Length) octets). Original conserve."
        }
        $phase = 'Remplacement'
        $status.Text = "Copie verifiee. Publication de $name ..."
        $form.Refresh()
        # Rename the verified copy on the server, then retrieve the live path.
        # Never truncate the live file, even if the server refuses the rename.
        try { [void](Invoke-SchoolFtps $name $dst $credential -Promote $stage) }
        catch {
            $renameError = $_.Exception.Message
            if (!(Invoke-SchoolFtps $name $dst $credential) -or (Get-FileHash -LiteralPath $dst).Hash -ne $expected) {
                throw $renameError
            }
        }
        if ((Get-FileHash -LiteralPath $dst).Hash -ne $expected) { throw 'Controle final incorrect.' }
        $script:summary = "$initial -> $($bytes.Length) octets. "
    } catch { throw "$name - $phase : $($_.Exception.Message)" }
    finally {
        [IO.File]::Delete($src)
        [IO.File]::Delete($dst)
    }
}
$testCredential = [pscredential]::new('test',(ConvertTo-SecureString 'dummy' -AsPlainText -Force))
[void](Invoke-SchoolFtps 'index.html' '' $testCredential -TestConfig)
if ($Check) { Write-Output 'FTPS helper OK (offline)' }
$batch = [ordered]@{}
foreach ($name in $Files) {
    $batch[$name] = Get-PublishBytes $name
    if ($Check) {
        $probe = Get-SchoolUrl $name
        Write-Output "$probe TLS=required bytes=$($batch[$name].Length)"
    }
}
[Windows.Forms.Application]::EnableVisualStyles()
$form = New-Object Windows.Forms.Form
$form.Text = 'Kawkab Al Ouloum | FTPS v5'
$form.ClientSize = New-Object Drawing.Size(500,407)
$form.Font = New-Object Drawing.Font('Segoe UI',10)
$form.StartPosition = 'CenterScreen'
$form.FormBorderStyle = 'FixedDialog'
$form.MaximizeBox = $false
$form.BackColor = [Drawing.Color]::White
function Add-SchoolField($type,$caption,$top,$height) {
    $field = New-Object "Windows.Forms.$type"
    $field.SetBounds(24,$top,452,$height)
    $field.Text = $caption
    $form.Controls.Add($field)
    return $field
}
$title = Add-SchoolField Label 'Publier sur kawkab-alouloum.site.je' 16 32
$title.Font = New-Object Drawing.Font('Segoe UI',14,[Drawing.FontStyle]::Bold)
$info = Add-SchoolField Label "FTPS   |   ftpupload.net:21   |   $user" 54 24
$list = Add-SchoolField ListBox '' 86 99
foreach ($name in $batch.Keys) { [void]$list.Items.Add("/htdocs/$name") }
$label = Add-SchoolField Label 'Mot de passe FTP (non enregistre)' 193 23
$password = Add-SchoolField TextBox '' 218 30
$password.UseSystemPasswordChar = $true
$status = Add-SchoolField Label 'Verification avant envoi. Seuls les fichiers modifies seront publies.' 262 61
$submit = Add-SchoolField Button 'Se connecter et publier' 336 46
$submit.BackColor = [Drawing.Color]::FromArgb(33,72,140)
$submit.ForeColor = [Drawing.Color]::White
$submit.FlatStyle = 'Flat'
$form.AcceptButton = $submit
$form.Add_Shown({$form.Activate(); [void]$password.Focus()})
$submit.Add_Click({
    if (!$password.Text.Length) { $status.Text='Saisissez le mot de passe FTP.'; return }
    $credential = [pscredential]::new($user,(ConvertTo-SecureString $password.Text -AsPlainText -Force))
    $password.Clear()
    $submit.Enabled = $false
    try {
        foreach ($name in $batch.Keys) {
            $status.Text = "Lecture initiale : $name"
            $form.Refresh()
            Send-SchoolFile $name $batch[$name] $credential
            [Console]::WriteLine("Verified: $name")
        }
        $status.Text = "Publication verifiee ($($batch.Count) fichier(s)). Actualisez le site avec Ctrl + F5."
        $submit.Text = 'Termine'
        $password.Enabled = $false
    } catch {
        $status.Text = $_.Exception.Message
        [Console]::WriteLine("Publication failed: $name")
        $submit.Enabled = $true
        [void]$password.Focus()
    } finally { if ($credential) { $credential.Password.Dispose() } }
})
try {
    if ($Check) {
        Write-Output "Form ready: $($list.Items.Count) file(s), masked=$($password.UseSystemPasswordChar)"
    } else { [void]$form.ShowDialog() }
} finally { $form.Dispose() }
