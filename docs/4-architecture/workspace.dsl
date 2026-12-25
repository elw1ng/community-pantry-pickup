workspace "Community Pantry Pickup" "A neighborhood pantry coordinates donated food and visitor pickups." {

    model {
        visitor = person "Pantry Visitor" "Finds available food and requests a pickup."
        coordinator = person "Pantry Coordinator" "Records donations and prepares pickup handoffs."

        pantry = softwareSystem "Community Pantry Pickup" "Tracks pantry inventory and coordinates food pickups." {
            webApp = container "Web App" "The visitor and coordinator interface." "HTML, CSS, JavaScript" "Browser"
            api = container "Pickup API" "Validates pickup requests, reserves stock, and applies request transitions." "Node.js HTTP" "API"
            database = container "SQLite Database" "Stores pantry people, food items, donations, requests, and lines." "SQLite" "Database"
        }

        sms = softwareSystem "SMS Service" "Delivers pickup confirmations and ready-for-pickup notices." "External"

        visitor -> pantry "Requests and tracks food pickups" "HTTPS"
        coordinator -> pantry "Records donations and manages handoffs" "HTTPS"
        pantry -> sms "Requests visitor notifications" "HTTPS"

        visitor -> webApp "Requests a pickup" "HTTPS"
        coordinator -> webApp "Records donations and prepares pickups" "HTTPS"
        webApp -> api "Submits pickup requests and coordinator actions" "JSON/HTTPS"
        api -> database "Checks and updates inventory and pickup records" "SQL"
        api -> sms "Sends pickup notifications" "HTTPS (simulated in Lab 5)"
    }

    views {
        systemContext pantry "context" {
            include *
            autolayout lr
        }
        container pantry "containers" {
            include *
            autolayout lr
        }
        styles {
            element "Person" {
                shape Person
                background #08427b
                color #ffffff
            }
            element "Software System" {
                background #1168bd
                color #ffffff
            }
            element "External" {
                background #8a8a8a
                color #ffffff
            }
            element "Container" {
                background #438dd5
                color #ffffff
            }
            element "Database" {
                shape Cylinder
            }
            element "Browser" {
                shape WebBrowser
            }
        }
    }
}
