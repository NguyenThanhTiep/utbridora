
pipeline {
    agent any

    options {
        skipDefaultCheckout(true)
    }

    stages {
        stage('Checkout GitHub') {
            steps {
                checkout scm
            }
        }

        stage('Check Environment') {
            steps {
                bat 'java -version'
                bat 'mvnw.cmd -v'
            }
        }

        stage('Build') {
            steps {
                bat 'mvnw.cmd clean compile'
            }
        }

        stage('Unit Test') {
            steps {
                bat 'mvnw.cmd test'
                error('TEST: Simulated failure for Jira integration')
            }
        }

        stage('Package') {
            steps {
                bat 'mvnw.cmd package -DskipTests'
            }
        }
    }

    post {
        always {
            junit allowEmptyResults: true,
                  testResults: '**/target/surefire-reports/*.xml'
        }

        success {
            echo 'UTBridora BUILD SUCCESS'
        }

        unsuccessful {
            script {
                if (currentBuild.currentResult in ['FAILURE', 'UNSTABLE']) {
                    echo 'UTBridora BUILD OR TEST FAILED'

                    withCredentials([
                        string(
                            credentialsId: 'jira-webhook-url',
                            variable: 'JIRA_WEBHOOK_URL'
                        ),
                        string(
                            credentialsId: 'jira-webhook-secret',
                            variable: 'JIRA_WEBHOOK_SECRET'
                        )
                    ]) {
                        powershell '''
                            $ErrorActionPreference = "Stop"

                            $body = @{
                                jobName = $env:JOB_NAME
                                buildNumber = $env:BUILD_NUMBER
                                status = "FAILURE"
                                error = "Build or unit test failed. Check Jenkins Console Output."
                                buildUrl = $env:BUILD_URL
                            } | ConvertTo-Json

                            $headers = @{
                                "X-Automation-Webhook-Token" = $env:JIRA_WEBHOOK_SECRET
                            }

                            Invoke-RestMethod `
                                -Uri $env:JIRA_WEBHOOK_URL `
                                -Method Post `
                                -Headers $headers `
                                -ContentType "application/json" `
                                -Body $body

                            Write-Host "Webhook sent to Jira successfully."
                        '''
                    }
                }
            }
        }
    }
}
