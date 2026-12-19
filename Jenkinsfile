
pipeline {
    agent any

    options {
        skipDefaultCheckout(true)
    }

    stages {
        stage('Checkout GitHub') {
            steps {
                deleteDir()
                checkout scm
            }
        }

        stage('Check Environment') {
            steps {
                bat 'java -version'
                bat 'call mvnw.cmd -v'
                bat 'node -v'
                bat 'call npm.cmd -v'
            }
        }

        stage('Backend - Build and Test') {
            steps {
                catchError(
                    buildResult: 'FAILURE',
                    stageResult: 'FAILURE',
                    catchInterruptions: false
                ) {
                    echo 'START BACKEND BUILD'

                    bat 'call mvnw.cmd clean compile'

                    echo 'START BACKEND UNIT TEST'

                    bat 'call mvnw.cmd test'

                    bat 'if not exist "target\\surefire-reports\\TEST-*.xml" exit /b 1'

                    echo 'START BACKEND PACKAGE'

                    bat 'call mvnw.cmd package -DskipTests'

                    echo 'BACKEND BUILD AND TEST SUCCESS'
                }
            }
        }

        stage('Frontend - Build and Test') {
            steps {
                catchError(
                    buildResult: 'FAILURE',
                    stageResult: 'FAILURE',
                    catchInterruptions: false
                ) {
                    dir('web-demo') {
                        echo 'INSTALL FRONTEND DEPENDENCIES'

                        bat 'call npm.cmd ci --include=dev'

                        echo 'START FRONTEND UNIT TEST'

                        withEnv([
                            'PLAYWRIGHT_JUNIT_OUTPUT_NAME=test-results/junit.xml'
                        ]) {
                            bat 'call npm.cmd run test:unit -- --reporter=list,junit'
                        }

                        bat 'if not exist "test-results\\junit.xml" exit /b 1'

                        echo 'START FRONTEND BUILD'

                        bat 'call npm.cmd run build'

                        echo 'FRONTEND BUILD AND TEST SUCCESS'
                    }
                }
            }
        }
    }

    post {
        always {
            junit allowEmptyResults: true,
                  testResults: 'target/surefire-reports/*.xml,web-demo/test-results/junit.xml'
        }

        success {
            echo 'UTBridora BACKEND AND FRONTEND BUILD SUCCESS'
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
                                error = "Backend or Frontend build/unit test failed. Check Jenkins Console Output and Test Results."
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
