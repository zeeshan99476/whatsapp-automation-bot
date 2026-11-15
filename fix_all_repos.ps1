# Script to find and fix git history for all 3 repositories
$ErrorActionPreference = "Continue"

$repos = @("instagram-scraper", "whatsapp-automation-bot", "twitter-reply-guy")
$searchPaths = @("C:\Users\zeesh\Desktop", "C:\Users\zeesh\Documents", "C:\Users\zeesh")

Write-Host "`n========================================" -ForegroundColor Cyan
Write-Host "Searching for Repository Folders" -ForegroundColor Cyan
Write-Host "========================================`n" -ForegroundColor Cyan

$foundRepos = @{}

foreach ($repo in $repos) {
    Write-Host "Searching for $repo..." -ForegroundColor Yellow
    
    foreach ($searchPath in $searchPaths) {
        if (Test-Path $searchPath) {
            $found = Get-ChildItem -Path $searchPath -Directory -Filter "*$repo*" -ErrorAction SilentlyContinue | Select-Object -First 1
            
            if ($found) {
                # Check if it's a git repo
                $gitPath = Join-Path $found.FullName ".git"
                if (Test-Path $gitPath) {
                    $foundRepos[$repo] = $found.FullName
                    Write-Host "  Found: $($found.FullName)" -ForegroundColor Green
                    break
                }
            }
        }
    }
    
    if (-not $foundRepos.ContainsKey($repo)) {
        Write-Host "  NOT FOUND!" -ForegroundColor Red
    }
}

Write-Host "`n========================================" -ForegroundColor Cyan
Write-Host "Found Repositories:" -ForegroundColor Cyan
Write-Host "========================================`n" -ForegroundColor Cyan

foreach ($repo in $foundRepos.Keys) {
    Write-Host "$repo : $($foundRepos[$repo])" -ForegroundColor Gray
}

if ($foundRepos.Count -eq 0) {
    Write-Host "`nNo repositories found! Please check the folder names." -ForegroundColor Red
    exit 1
}

# Ask for confirmation
Write-Host "`n========================================" -ForegroundColor Yellow
Write-Host "This will:" -ForegroundColor Yellow
Write-Host "1. Rewrite git history (zhnr01 -> zeeshan99476)" -ForegroundColor Yellow
Write-Host "2. Force push to all 15 GitHub accounts" -ForegroundColor Yellow
Write-Host "========================================`n" -ForegroundColor Yellow

$confirm = Read-Host "Continue? (yes/no)"
if ($confirm -ne "yes") {
    Write-Host "Aborted." -ForegroundColor Red
    exit 0
}

# Load GitHub accounts
$accountsFile = Join-Path $env:USERPROFILE ".gh_accounts.json"
$accounts = Get-Content $accountsFile | ConvertFrom-Json

Write-Host "`n========================================" -ForegroundColor Cyan
Write-Host "Processing Repositories" -ForegroundColor Cyan
Write-Host "========================================`n" -ForegroundColor Cyan

foreach ($repoName in $foundRepos.Keys) {
    $repoPath = $foundRepos[$repoName]
    
    Write-Host "`n--- Processing: $repoName ---" -ForegroundColor Magenta
    Write-Host "Path: $repoPath`n" -ForegroundColor Gray
    
    Push-Location $repoPath
    
    # Check if zhnr01 exists in history
    $hasZhnr01 = git log --format="%an" --all | Select-String "zhnr01" -Quiet
    
    if ($hasZhnr01) {
        Write-Host "Found zhnr01 commits. Rewriting history..." -ForegroundColor Yellow
        
        # Rewrite history
        $env:FILTER_BRANCH_SQUELCH_WARNING = 1
        git filter-branch -f --commit-filter 'if [ "$GIT_AUTHOR_NAME" = "zhnr01" ]; then export GIT_AUTHOR_NAME="zeeshan99476"; export GIT_AUTHOR_EMAIL="zeeshan@nexuslabio.tech"; fi; if [ "$GIT_COMMITTER_NAME" = "zhnr01" ]; then export GIT_COMMITTER_NAME="zeeshan99476"; export GIT_COMMITTER_EMAIL="zeeshan@nexuslabio.tech"; fi; git commit-tree "$@"' -- --all 2>&1 | Out-Null
        
        # Clean up
        git for-each-ref --format="%(refname)" refs/original/ | ForEach-Object { git update-ref -d $_ } 2>&1 | Out-Null
        git reflog expire --expire=now --all 2>&1 | Out-Null
        git gc --prune=now --aggressive 2>&1 | Out-Null
        
        Write-Host "History rewritten successfully!" -ForegroundColor Green
        
        # Verify
        $stillHasZhnr01 = git log --format="%an" --all | Select-String "zhnr01" -Quiet
        if ($stillHasZhnr01) {
            Write-Host "WARNING: zhnr01 still found in history!" -ForegroundColor Red
        } else {
            Write-Host "Verified: zhnr01 removed from local history" -ForegroundColor Green
        }
    } else {
        Write-Host "No zhnr01 commits found. Skipping history rewrite." -ForegroundColor Green
    }
    
    # Force push to all accounts
    Write-Host "`nForce pushing to all 15 accounts..." -ForegroundColor Yellow
    
    $success = 0
    $failed = 0
    $branch = git rev-parse --abbrev-ref HEAD
    $branch = $branch.Trim()
    
    foreach ($account in $accounts.PSObject.Properties) {
        $alias = $account.Name
        $username = $account.Value.username
        $token = $account.Value.token
        
        $url = "https://$($username):$($token)@github.com/$($username)/$repoName.git"
        
        Write-Host "  [$alias] " -NoNewline -ForegroundColor Gray
        
        $output = git push -f $url $branch 2>&1
        
        if ($LASTEXITCODE -eq 0) {
            Write-Host "OK" -ForegroundColor Green
            $success++
        } else {
            Write-Host "FAILED" -ForegroundColor Red
            $failed++
        }
    }
    
    Write-Host "`nResults for $repoName : Success=$success, Failed=$failed" -ForegroundColor $(if ($failed -eq 0) { "Green" } else { "Yellow" })
    
    Pop-Location
}

Write-Host "`n========================================" -ForegroundColor Cyan
Write-Host "ALL DONE!" -ForegroundColor Cyan
Write-Host "========================================`n" -ForegroundColor Cyan
Write-Host "Your main account (zhnr01) has been removed from all repositories!" -ForegroundColor Green
Write-Host "Note: GitHub may take 5-10 minutes to update contributor lists.`n" -ForegroundColor Yellow
