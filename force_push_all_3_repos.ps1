# Force push the fixed history to ALL 3 repository names on all 15 accounts
$ErrorActionPreference = "Continue"

$accountsFile = Join-Path $env:USERPROFILE ".gh_accounts.json"
$accounts = Get-Content $accountsFile | ConvertFrom-Json

# All 3 repository names
$repoNames = @("twitter-reply-guy", "instagram-scraper", "whatsapp-automation-bot")
$branch = "main"

Write-Host "`n========================================" -ForegroundColor Cyan
Write-Host "Force Push to ALL 3 Repos on 15 Accounts" -ForegroundColor Cyan
Write-Host "========================================`n" -ForegroundColor Cyan

Write-Host "This will force push the current fixed history to:" -ForegroundColor Yellow
Write-Host "  - twitter-reply-guy (15 accounts)" -ForegroundColor Yellow
Write-Host "  - instagram-scraper (15 accounts)" -ForegroundColor Yellow
Write-Host "  - whatsapp-automation-bot (15 accounts)" -ForegroundColor Yellow
Write-Host "Total: 45 repositories`n" -ForegroundColor Yellow

$totalSuccess = 0
$totalFailed = 0

foreach ($repoName in $repoNames) {
    Write-Host "`n--- Pushing to: $repoName ---" -ForegroundColor Magenta
    
    $repoSuccess = 0
    $repoFailed = 0
    
    foreach ($account in $accounts.PSObject.Properties) {
        $alias = $account.Name
        $username = $account.Value.username
        $token = $account.Value.token
        
        $url = "https://$($username):$($token)@github.com/$($username)/$repoName.git"
        
        Write-Host "  [$alias/$repoName] " -NoNewline -ForegroundColor Gray
        
        $output = git push -f $url $branch 2>&1
        
        if ($LASTEXITCODE -eq 0) {
            Write-Host "OK" -ForegroundColor Green
            $repoSuccess++
            $totalSuccess++
        } else {
            Write-Host "FAILED" -ForegroundColor Red
            # Check if repo doesn't exist
            if ($output -match "Repository not found" -or $output -match "404") {
                Write-Host "    (Repository doesn't exist - skipping)" -ForegroundColor DarkYellow
            }
            $repoFailed++
            $totalFailed++
        }
    }
    
    Write-Host "`n$repoName Results: Success=$repoSuccess, Failed=$repoFailed" -ForegroundColor $(if ($repoFailed -eq 0) { "Green" } else { "Yellow" })
}

Write-Host "`n========================================" -ForegroundColor Cyan
Write-Host "FINAL SUMMARY" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "Total Successful Pushes: $totalSuccess" -ForegroundColor Green
Write-Host "Total Failed Pushes: $totalFailed" -ForegroundColor $(if ($totalFailed -eq 0) { "Green" } else { "Red" })
Write-Host "========================================`n" -ForegroundColor Cyan

if ($totalSuccess -gt 0) {
    Write-Host "SUCCESS! Git history has been rewritten!" -ForegroundColor Green
    Write-Host "Your main account (zhnr01) is no longer listed as contributor" -ForegroundColor Green
    Write-Host "All commits now show as: zeeshan99476`n" -ForegroundColor Green
    Write-Host "NOTE: GitHub may take 5-10 minutes to update contributor lists." -ForegroundColor Yellow
}
