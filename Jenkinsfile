
pipeline {
    agent {
        label 'utbridora-windows'
    }

    options {
        disableConcurrentBuilds()
        skipDefaultCheckout(true)
    }

    stages {
        stage('Check Windows Agent') {
            steps {
                bat 'whoami'
                bat 'java -version'
                bat 'git --version'
                bat 'node --version'
                bat 'npm.cmd --version'
            }
        }

        stage('Checkout GitHub') {
            steps {
                deleteDir()
                checkout scm
                echo "Git Branch: ${env.BRANCH_NAME}"
                bat 'git log -1 --oneline'
            }
        }

        stage('Detect Jira Task') {
            steps {
                script {
                    env.JIRA_ISSUE_KEY = powershell(
                        returnStdout: true,
                        script: '''
                            $pattern = 'UCCT-[0-9]+'
                            $branchName = [string]$env:BRANCH_NAME

                            $branchKeys = @(
                                [regex]::Matches($branchName, $pattern) |
                                ForEach-Object { $_.Value } |
                                Select-Object -Unique
                            )

                            $commit = git log -1 --format=%B

                            $commitKeys = @(
                                [regex]::Matches(
                                    ($commit -join ' '), $pattern
                                ) |
                                ForEach-Object { $_.Value } |
                                Select-Object -Unique
                            )

                            if ($branchKeys.Count -eq 1) {
                                Write-Output $branchKeys[0]
                            }
                            elseif (
                                $branchKeys.Count -eq 0 -and
                                $commitKeys.Count -eq 1
                            ) {
                                Write-Output $commitKeys[0]
                            }
                        '''
                    ).trim()

                    if (env.JIRA_ISSUE_KEY) {
                        echo "Jira Task: ${env.JIRA_ISSUE_KEY}"
                    } else {
                        echo 'Khong xac dinh duoc Jira Task'
                    }
                }
            }
        }

        stage('Backend Testing') {
            steps {
                catchError(
                    buildResult: 'FAILURE',
                    stageResult: 'FAILURE'
                ) {
                    bat 'call mvnw.cmd "-Dtest=Basic*Test" test'
                }
            }
        }

        stage('Frontend Testing') {
            steps {
                dir('web-demo') {
                    catchError(
                        buildResult: 'FAILURE',
                        stageResult: 'FAILURE'
                    ) {
                        bat 'call npm.cmd ci'
                        bat 'call npm.cmd run codecept:install'
                        bat 'call npm.cmd run test:codecept:headless'
                    }
                }
            }
        }
    }

    post {
        always {
            catchError(buildResult: 'FAILURE') {
                junit testResults: 'target/surefire-reports/TEST-vn.utbridora.auth.basic.*.xml',
                      skipPublishingChecks: true
            }

            catchError(buildResult: 'FAILURE') {
                junit testResults: 'web-demo/test-results/codecept/junit.xml',
                      skipPublishingChecks: true
            }

            archiveArtifacts artifacts: 'web-demo/test-results/codecept/*.failed.png',
                             allowEmptyArchive: true

            script {
                if (env.JIRA_ISSUE_KEY) {
                    jiraSendBuildInfo(
                        site: 'ut-team-mwffa3g4.atlassian.net',
                        branch: env.JIRA_ISSUE_KEY
                    )
                } else {
                    echo 'Bo qua gui Jira: chua xac dinh Task'
                }
            }
        }
    }
}
