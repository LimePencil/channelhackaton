import requests
import logging
from app.config import settings

logger = logging.getLogger(__name__)


class ChannelTalkService:
    def __init__(self):
        self.access_key = settings.channel_talk_access_key
        self.secret = settings.channel_talk_secret
        self.base_url = "https://api.channel.io/open/v5"
    
    def get_headers(self):
        """Get authentication headers for Channel Talk API"""
        return {
            "Content-Type": "application/json",
            "X-Access-Key": self.access_key,
            "X-Access-Secret": self.secret
        }
    
    async def send_message(self, chat_id: str, message: str) -> bool:
        """
        Send a message to a chat in Channel Talk
        """
        try:
            url = f"{self.base_url}/chats/{chat_id}/messages"
            payload = {
                "blocks": [
                    {
                        "type": "text",
                        "value": message
                    }
                ]
            }
            
            response = requests.post(
                url,
                json=payload,
                headers=self.get_headers()
            )
            
            if response.status_code == 200:
                logger.info(f"Successfully sent message to chat {chat_id}")
                return True
            else:
                logger.error(f"Failed to send message: {response.status_code} - {response.text}")
                return False
                
        except Exception as e:
            logger.error(f"Error sending message to Channel Talk: {str(e)}")
            return False
    
    def get_user_info(self, user_id: str) -> dict:
        """Get user information from Channel Talk"""
        try:
            url = f"{self.base_url}/users/{user_id}"
            response = requests.get(url, headers=self.get_headers())
            
            if response.status_code == 200:
                return response.json()
            else:
                logger.error(f"Failed to get user info: {response.status_code}")
                return {}
                
        except Exception as e:
            logger.error(f"Error getting user info: {str(e)}")
            return {}


# Global service instance
channel_talk_service = ChannelTalkService()


async def send_message_to_channel_talk(chat_id: str, message: str) -> bool:
    """Helper function to send message"""
    return await channel_talk_service.send_message(chat_id, message)

