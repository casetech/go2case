// go2case-dev: build once, test, deploy to DEV, then hand the same images to go2case-test.
// Runs automatically when main changes (polled every 5 minutes) or on demand.
pipeline {
  agent any

  options {
    timestamps()
    disableConcurrentBuilds()
    timeout(time: 45, unit: 'MINUTES')
  }

  triggers {
    pollSCM('H/5 * * * *')
  }

  environment {
    ENV_NAME = 'dev'
    WEB_PORT = '8081'
  }

  stages {
    stage('Checkout') {
      steps {
        checkout scm
        script {
          env.IMAGE_TAG = sh(script: 'git rev-parse --short=10 HEAD', returnStdout: true).trim()
          currentBuild.displayName = "#${env.BUILD_NUMBER} ${env.IMAGE_TAG}"
          currentBuild.description = sh(script: 'git log -1 --pretty=%s', returnStdout: true).trim()
        }
      }
    }

    stage('Backend tests') {
      steps {
        // The Dockerfile's "test" stage runs pytest; any failing test fails the build.
        sh 'docker build --target test -t go2case-backend-test:$IMAGE_TAG backend'
      }
    }

    stage('Build images') {
      parallel {
        stage('Backend image') {
          steps {
            sh '''
              docker build --target runtime \
                --label go2case.tag=$IMAGE_TAG \
                -t go2case-backend:$IMAGE_TAG -t go2case-backend:dev backend
            '''
          }
        }
        stage('Frontend image') {
          steps {
            // Compiles the Angular app; a TypeScript or template error fails the build.
            sh '''
              docker build \
                --label go2case.tag=$IMAGE_TAG \
                -t go2case-frontend:$IMAGE_TAG -t go2case-frontend:dev frontend
            '''
          }
        }
      }
    }

    stage('Deploy to DEV') {
      steps {
        withCredentials([
          string(credentialsId: 'go2case-dev-db-password', variable: 'POSTGRES_PASSWORD'),
          string(credentialsId: 'go2case-dev-jwt-secret', variable: 'JWT_SECRET')
        ]) {
          sh 'bash jenkins/scripts/deploy.sh $ENV_NAME $IMAGE_TAG $WEB_PORT'
        }
      }
    }

    stage('Smoke test DEV') {
      steps {
        sh 'bash jenkins/scripts/smoke.sh $ENV_NAME'
      }
    }
  }

  post {
    success {
      echo "DEV is running ${env.IMAGE_TAG} at http://localhost:${env.WEB_PORT}"
      script {
        if (params.PROMOTE_TO_TEST) {
          build job: 'go2case-test', wait: false,
                parameters: [string(name: 'IMAGE_TAG', value: env.IMAGE_TAG)]
        }
      }
    }
    always {
      sh 'docker image rm go2case-backend-test:$IMAGE_TAG >/dev/null 2>&1 || true'
    }
  }
}
