pipeline {
    agent any

    tools {
        // Configure this exact name under Manage Jenkins > Tools.
        jdk 'JDK-21'
    }

    options {
        timestamps()
        disableConcurrentBuilds()
        timeout(time: 30, unit: 'MINUTES')
    }

    stages {
        stage('Resolve Jira task') {
            steps {
                script {
                    def sourceBranch = env.CHANGE_BRANCH ?: env.BRANCH_NAME ?: ''
                    def matcher = sourceBranch =~ /([A-Z][A-Z0-9]+-\d+)/
                    if (!matcher.find()) {
                        error("Branch '${sourceBranch}' must contain a Jira key, for example qa05/UCCT-2-jenkins-jira")
                    }
                    env.JIRA_ISSUE_KEY = matcher.group(1)
                    echo "Jira task: ${env.JIRA_ISSUE_KEY}"
                }
            }
        }

        stage('Java unit tests') {
            steps {
                bat label: 'Run Maven unit tests', script: 'call mvnw.cmd -B test'
            }
        }
    }

    post {
        always {
            script {
                try {
                    junit testResults: 'target/surefire-reports/TEST-*.xml', allowEmptyResults: false
                } catch (err) {
                    echo "JUnit report collection failed: ${err.getMessage()}"
                    currentBuild.result = 'FAILURE'
                }
                archiveArtifacts artifacts: 'target/surefire-reports/**', allowEmptyArchive: true

                if (env.JIRA_ISSUE_KEY && env.JIRA_BASE_URL) {
                    def result = currentBuild.currentResult ?: 'SUCCESS'
                    def branch = env.CHANGE_BRANCH ?: env.BRANCH_NAME ?: '(unknown)'
                    def commit = env.GIT_COMMIT ?: '(not available)'
                    def report = "[QA_RESULT] ${result}\nBuild: ${env.BUILD_URL ?: '(build URL unavailable)'}\nBranch: ${branch}\nCommit: ${commit}\nTest command: .\\mvnw.cmd -B test\nJUnit: target/surefire-reports/"
                    try {
                        withCredentials([usernamePassword(credentialsId: 'jira-api', usernameVariable: 'JIRA_USER', passwordVariable: 'JIRA_TOKEN')]) {
                            withEnv(["QA_RESULT_TEXT=${report}", "QA_ISSUE_KEY=${env.JIRA_ISSUE_KEY}"]) {
                                powershell(label: 'Report result to Jira', script: '''
                                    $ErrorActionPreference = 'Stop'
                                    $base = $env:JIRA_BASE_URL.TrimEnd('/')
                                    $pair = "{0}:{1}" -f $env:JIRA_USER, $env:JIRA_TOKEN
                                    $encoded = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($pair))
                                    $headers = @{ Authorization = "Basic $encoded"; Accept = 'application/json' }
                                    $body = @{ body = $env:QA_RESULT_TEXT } | ConvertTo-Json -Depth 4
                                    $uri = "$base/rest/api/2/issue/$($env:QA_ISSUE_KEY)/comment"
                                    Invoke-RestMethod -Method Post -Uri $uri -Headers $headers -ContentType 'application/json; charset=utf-8' -Body $body | Out-Null
                                ''')
                            }
                        }
                    } catch (err) {
                        echo "Could not report this build to Jira. Check JIRA_BASE_URL and the Jenkins credential jira-api. Details: ${err.getMessage()}"
                        currentBuild.result = 'UNSTABLE'
                    }
                } else {
                    echo 'Jira report skipped. Configure JIRA_BASE_URL and use a branch containing a Jira issue key.'
                }
            }
        }
    }
}
