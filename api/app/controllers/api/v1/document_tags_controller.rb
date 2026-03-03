# frozen_string_literal: true

module Api
  module V1
    class DocumentTagsController < ApplicationController
      before_action :set_document

      def create
        tag = current_user.tags.find(params[:tag_id])
        @document.tags << tag unless @document.tags.include?(tag)
        render json: { message: 'Tag applied' }, status: :created
      rescue ActiveRecord::RecordNotFound
        render json: { error: 'Not found' }, status: :not_found
      end

      def destroy
        tag = current_user.tags.find(params[:id])
        @document.tags.delete(tag)
        render json: { message: 'Tag removed' }
      rescue ActiveRecord::RecordNotFound
        render json: { error: 'Not found' }, status: :not_found
      end

      private

      def set_document
        @document = current_user.documents.find(params[:document_id])
      rescue ActiveRecord::RecordNotFound
        render json: { error: 'Not found' }, status: :not_found
      end
    end
  end
end
